import type { IncomingMessage, ServerResponse } from 'node:http'
import { createCheckoutOrder, getCheckoutOrder } from './db'
import { CheckoutValidationError, getDeliveryAvailability } from '../services/delivery'
import type { CheckoutInput } from '../types/store'

function send(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}

// Shared by Vite and Express; accepts either a raw stream or Express JSON body.
export async function handleCheckoutApi(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = new URL(req.url || '/', 'http://localhost')
  if (!url.pathname.startsWith('/api/checkout/')) return false
  try {
    if (req.method === 'GET' && url.pathname === '/api/checkout/windows') {
      send(res, 200, getDeliveryAvailability(url.searchParams.get('date') || ''))
    } else if (req.method === 'POST' && url.pathname === '/api/checkout/orders') {
      let input: CheckoutInput
      const parsed = (req as IncomingMessage & { body?: CheckoutInput }).body
      if (parsed !== undefined) input = parsed
      else {
        let body = ''
        for await (const chunk of req) {
          body += chunk.toString()
          if (Buffer.byteLength(body) > 8192) throw new CheckoutValidationError('Requisição muito grande.')
        }
        try { input = JSON.parse(body) } catch { throw new CheckoutValidationError('Corpo JSON inválido.') }
      }
      send(res, 201, createCheckoutOrder(input))
    } else if (req.method === 'GET' && /^\/api\/checkout\/orders\/[^/]+$/.test(url.pathname)) {
      const id = decodeURIComponent(url.pathname.split('/').pop()!).trim().toUpperCase()
      const order = getCheckoutOrder(id)
      send(res, order ? 200 : 404, order || { error: 'Pedido demonstrativo não localizado.' })
    } else {
      send(res, 404, { error: 'Endpoint não encontrado.' })
    }
  } catch (error) {
    const invalid = error instanceof CheckoutValidationError
    send(res, invalid ? 400 : 500, { error: invalid ? error.message : 'Não foi possível concluir a operação. Tente novamente.' })
  }
  return true
}
