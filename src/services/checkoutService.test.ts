import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkoutService } from './checkoutService'

afterEach(() => vi.unstubAllGlobals())
describe('checkout service (no fallback)', () => {
  it('never fabricates confirmation or overwrites pinned storage on network/API failure', async () => {
    localStorage.setItem('cockpit_store_order_v1', 'original-demo')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    await expect(checkoutService.create({ productId: 'prod-orbit', date: '2026-12-03', windowId: 'morning' })).rejects.toThrow('Nenhuma confirmação foi recebida')
    await expect(checkoutService.order('missing')).rejects.toThrow()
    expect(localStorage.getItem('cockpit_store_order_v1')).toBe('original-demo')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Janela indisponível' }), { status: 400 })))
    await expect(checkoutService.create({ productId: 'prod-orbit', date: '2026-12-03', windowId: 'morning' })).rejects.toThrow('Janela indisponível')
  })
  it('submits only the selection to API and returns server data without cache writes', async () => {
    const response = { id: 'DEMO-server' }
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(response)))
    vi.stubGlobal('fetch', fetcher)
    const input = { productId: 'prod-orbit', date: '2026-12-03', windowId: 'morning' }
    expect(await checkoutService.create(input)).toEqual(response)
    expect(fetcher).toHaveBeenCalledWith('/api/checkout/orders', expect.objectContaining({ method: 'POST', body: JSON.stringify(input) }))
  })
})
