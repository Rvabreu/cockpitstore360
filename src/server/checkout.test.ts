// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import Database from 'better-sqlite3'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import express from 'express'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { getDeliveryAvailability } from '../services/delivery'

let db: typeof import('./db')
let tmp: string
const cwd = process.cwd()
const now = new Date('2026-12-02T12:00:00Z')
const input = { productId: 'test-product', date: '2026-12-03', windowId: 'morning' }

function databaseSnapshot() {
  return ['orders', 'order_events', 'products', 'checkout_confirmations'].map((table) =>
    db.getDatabase().prepare(`SELECT * FROM ${table} ORDER BY rowid`).all())
}

beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'checkout-db-'))
  fs.mkdirSync(path.join(tmp, 'data'))
  process.chdir(tmp)
  const legacy = new Database(path.join(tmp, 'data/store.db'))
  legacy.exec(`CREATE TABLE orders (id TEXT PRIMARY KEY, product_id TEXT, product_name TEXT, variant TEXT, quantity INTEGER, total REAL, placed_at TEXT, current_step INTEGER);
    INSERT INTO orders VALUES ('CS-2048', 'original', 'Preserved order', 'Original', 2, 123, '2026-10-19', 2);
    CREATE TABLE order_events (id TEXT PRIMARY KEY, order_id TEXT, step_index INTEGER, title TEXT, detail TEXT, created_at TEXT);
    INSERT INTO order_events VALUES ('existing-event', 'CS-2048', 0, 'Original event', 'Original detail', '2026-10-19');`)
  legacy.close()
  db = await import('./db')
  db.getDatabase()
})
afterAll(() => {
  db.getDatabase().close()
  process.chdir(cwd)
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe('additive checkout persistence', () => {
  it('does not auto-reset existing orders even with zero products', () => {
    expect(db.getOrderWithEvents('CS-2048')).toMatchObject({ productName: 'Preserved order', total: 123, currentStep: 2 })
    expect(db.getAllProducts()).toEqual([])
    db.getDatabase().prepare('INSERT INTO products VALUES (?, ?, ?, ?, ?, ?, ?)').run('test-product', 'Test product', '', '', 42.5, '', now.toISOString())
  })
  it('calculates total, creates unique IDs and persists immutable snapshots across reopen', async () => {
    const before = db.getOrderWithEvents('CS-2048')
    const order = db.createCheckoutOrder({ ...input, total: 0 } as typeof input, now)
    const second = db.createCheckoutOrder(input, now)
    expect(second.id).not.toBe(order.id)
    expect(order).toMatchObject({ total: 42.5, quantity: 1, delivery: { date: input.date, windowId: 'morning' } })
    expect(order.confirmation.body).toContain('03/12/2026')
    expect(order.confirmation.body).toContain(order.delivery.windowLabel)
    expect(order.confirmation.body).toContain('Nenhum e-mail, pagamento ou envio real')
    db.getDatabase().prepare('UPDATE products SET name = ?, price = ? WHERE id = ?').run('Changed', 99, input.productId)
    db.getDatabase().close()
    vi.resetModules()
    db = await import('./db')
    expect(db.getCheckoutOrder(order.id)).toEqual(order)
    expect(db.getOrderWithEvents('CS-2048')).toEqual(before)
  })
  it.each([
    { ...input, productId: 'missing' }, { ...input, date: '2026-12-06' },
    { ...input, date: '2026-12-05', windowId: 'afternoon' }, { ...input, date: '2026-12-02' },
    { ...input, windowId: 'bogus' }, null,
  ])('rejects invalid inputs without inserting an order: %j', (invalid) => {
    const count = () => db.getDatabase().prepare('SELECT count(*) AS n FROM orders').get()
    const before = count()
    expect(() => db.createCheckoutOrder(invalid as typeof input, now)).toThrow()
    expect(count()).toEqual(before)
  })
  it('rolls back order and event when snapshot insert fails', () => {
    const connection = db.getDatabase()
    connection.exec("CREATE TRIGGER fail_snapshot BEFORE INSERT ON checkout_confirmations BEGIN SELECT RAISE(ABORT, 'snapshot failed'); END;")
    const before = connection.prepare('SELECT count(*) AS n FROM orders').get()
    const events = connection.prepare('SELECT count(*) AS n FROM order_events').get()
    expect(() => db.createCheckoutOrder(input, now)).toThrow('snapshot failed')
    expect(connection.prepare('SELECT count(*) AS n FROM orders').get()).toEqual(before)
    expect(connection.prepare('SELECT count(*) AS n FROM order_events').get()).toEqual(events)
    connection.exec('DROP TRIGGER fail_snapshot')
  })
  it('refuses reset with typed 409 conflict and preserves all persisted data', () => {
    db.createCheckoutOrder(input, now)
    const before = databaseSnapshot()
    expect(() => db.seedDatabase()).toThrow(db.SeedResetConflictError)
    try { db.seedDatabase() } catch (error) {
      expect(error).toMatchObject({ status: 409 })
    }
    expect(databaseSnapshot()).toEqual(before)
  })
})

describe.each(['express', 'vite'] as const)('%s checkout adapter', (adapter) => {
  it('serves availability, validation, create and reload identically', async () => {
    let server: http.Server
    if (adapter === 'express') {
      const { createApiRouter } = await import('./index')
      const app = express()
      // Production and standalone mount the router directly, without a JSON parser.
      app.use('/api', createApiRouter())
      server = http.createServer(app)
    } else {
      const { storeApiPlugin } = await import('./apiPlugin')
      let middleware!: (req: IncomingMessage, res: ServerResponse, next: () => void) => void
      const plugin = storeApiPlugin()
      const configure = plugin.configureServer as (server: unknown) => void
      configure({ middlewares: { use: (handler: typeof middleware) => { middleware = handler } } })
      server = http.createServer((req, res) => middleware(req, res, () => { res.statusCode = 404; res.end() }))
    }
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/checkout`
    try {
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
      let date = tomorrow
      if (!getDeliveryAvailability(date).windows.length) date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
      const availability = await fetch(`${url}/windows?date=${date}`)
      expect(availability.status).toBe(200)
      expect(await availability.json()).toEqual(getDeliveryAvailability(date))
      expect((await fetch(url.replace('/checkout', '/products'))).status).toBe(200)
      expect(await (await fetch(url.replace('/checkout', '/orders/CS-2048'))).json()).toMatchObject({ productName: 'Preserved order', events: [{ title: 'Original event' }] })
      const send = (body: string) => fetch(`${url}/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
      for (const body of ['{bad', 'null', '[]']) {
        const before = databaseSnapshot()
        const invalid = await send(body)
        expect(invalid.status).toBe(400)
        expect(invalid.headers.get('content-type')).toContain('application/json')
        expect(await invalid.json()).toEqual({ error: body === '{bad' ? 'Corpo JSON inválido.' : 'Informe produto, data e janela de entrega.' })
        expect(databaseSnapshot()).toEqual(before)
      }
      expect((await send(JSON.stringify({ ...input, date, windowId: 'bogus' }))).status).toBe(400)
      const created = await send(JSON.stringify({ ...input, date }))
      expect(created.status).toBe(201)
      const order = await created.json()
      expect(order.total).toBe(99)
      expect(await (await fetch(`${url}/orders/${order.id}`)).json()).toEqual(order)
      expect((await fetch(`${url}/orders/missing`)).status).toBe(404)
      const beforeReset = databaseSnapshot()
      const reset = await fetch(url.replace('/checkout', '/reset-seed'), { method: 'POST' })
      expect(reset.status).toBe(409)
      expect(reset.headers.get('content-type')).toContain('application/json')
      expect(await reset.json()).toEqual({ error: new db.SeedResetConflictError().message })
      expect(databaseSnapshot()).toEqual(beforeReset)
    } finally { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())) }
  })
})
