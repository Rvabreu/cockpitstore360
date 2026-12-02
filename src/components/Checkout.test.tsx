import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import Checkout from './Checkout'
import { INITIAL_PRODUCTS } from '../services/storeService'
import { getDeliveryAvailability } from '../services/delivery'
import type { CheckoutOrder } from '../types/store'

const now = new Date('2026-12-02T12:00:00Z')
const confirmed: CheckoutOrder = {
  id: 'DEMO-confirmed', productId: 'prod-orbit', productName: 'Orbit Headphones Pro', variant: 'Demonstração',
  quantity: 1, total: 699, placedAt: now.toISOString(), currentStep: 0, statusLabel: 'Confirmado', events: [],
  delivery: { date: '2026-12-03', windowId: 'morning', windowLabel: '9h às 12h (UTC · fictício)' },
  confirmation: { recipient: 'cliente@exemplo.invalid (destinatário fictício)', subject: 'DEMONSTRATIVA', body: 'Entrega: 03/12/2026, 9h às 12h (UTC · fictício). Nenhum e-mail, pagamento ou envio real será realizado.', simulatedAt: now.toISOString() },
}
let failWindows = false
let failCreate = false
let fetcher: ReturnType<typeof vi.fn>
beforeEach(() => {
  failWindows = false
  failCreate = false
  fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/products') return new Response(JSON.stringify(INITIAL_PRODUCTS))
    if (url.includes('/windows?')) {
      if (failWindows) throw new Error('offline')
      const date = new URL(url, 'http://localhost').searchParams.get('date')!
      return new Response(JSON.stringify(getDeliveryAvailability(date, now)))
    }
    if (init?.method === 'POST') {
      if (failCreate) return new Response(JSON.stringify({ error: 'Janela indisponível no servidor.' }), { status: 400 })
      return new Response(JSON.stringify(confirmed), { status: 201 })
    }
    return new Response(JSON.stringify(confirmed))
  })
  vi.stubGlobal('fetch', fetcher)
})
afterEach(() => vi.unstubAllGlobals())
async function select(date = '2026-12-03') {
  await screen.findByLabelText('Data de entrega fictícia (UTC)')
  fireEvent.change(screen.getByLabelText('Data de entrega fictícia (UTC)'), { target: { value: date } })
  if (date !== '2026-12-06') {
    fireEvent.click(await screen.findByRole('radio', { name: '9h às 12h (UTC · fictício)' }))
  }
}
describe('checkout journey', () => {
  it('selects delivery, reviews, confirms via API and recovers server snapshot on reload', async () => {
    const callback = vi.fn()
    const view = render(<Checkout productId="prod-orbit" onConfirmed={callback} />)
    await select()
    fireEvent.click(screen.getByRole('button', { name: 'Continuar para resumo' }))
    expect(screen.getByRole('heading', { name: 'Resumo do pedido' })).toHaveFocus()
    expect(screen.getByText('03/12/2026 · 9h às 12h (UTC · fictício)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pedido demonstrativo' }))
    await screen.findByRole('heading', { name: 'Pedido demonstrativo confirmado' })
    expect(callback).toHaveBeenCalledWith('DEMO-confirmed')
    expect(fetcher).toHaveBeenCalledWith('/api/checkout/orders', expect.objectContaining({ body: JSON.stringify({ productId: 'prod-orbit', date: '2026-12-03', windowId: 'morning' }) }))
    expect(screen.getByRole('region', { name: 'Prévia de e-mail demonstrativa' })).toHaveTextContent('não enviado')
    view.unmount()
    render(<Checkout productId="" orderId="DEMO-confirmed" onConfirmed={callback} />)
    await screen.findByText('DEMO-confirmed')
    expect(fetcher).toHaveBeenCalledWith('/api/checkout/orders/DEMO-confirmed', undefined)
    expect(screen.getByText('03/12/2026 · 9h às 12h (UTC · fictício)')).toBeInTheDocument()
  })
  it('blocks no-option date and clears stale window immediately when changing date', async () => {
    render(<Checkout productId="prod-orbit" onConfirmed={vi.fn()} />)
    await select()
    expect(screen.getByRole('button', { name: 'Continuar para resumo' })).toBeEnabled()
    fireEvent.change(screen.getByLabelText('Data de entrega fictícia (UTC)'), { target: { value: '2026-12-06' } })
    expect(screen.getByRole('button', { name: 'Continuar para resumo' })).toBeDisabled()
    await screen.findByText('Nenhuma janela disponível nesta data. Escolha outra data para continuar.')
    fireEvent.click(screen.getByRole('button', { name: 'Escolher outra data' }))
    expect(screen.getByLabelText('Data de entrega fictícia (UTC)')).toHaveFocus()
    fireEvent.change(screen.getByLabelText('Data de entrega fictícia (UTC)'), { target: { value: '2026-12-03' } })
    expect(await screen.findByRole('radio', { name: '9h às 12h (UTC · fictício)' })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Continuar para resumo' })).toBeDisabled()
  })
  it('announces API errors, blocks progression and retries without creating a fake order', async () => {
    failWindows = true
    render(<Checkout productId="prod-orbit" onConfirmed={vi.fn()} />)
    await screen.findByLabelText('Data de entrega fictícia (UTC)')
    fireEvent.change(screen.getByLabelText('Data de entrega fictícia (UTC)'), { target: { value: '2026-12-03' } })
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível acessar a API')
    expect(screen.getByRole('button', { name: 'Continuar para resumo' })).toBeDisabled()
    failWindows = false
    fireEvent.click(screen.getByRole('button', { name: 'Consultar novamente' }))
    fireEvent.click(await screen.findByRole('radio', { name: '9h às 12h (UTC · fictício)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continuar para resumo' }))
    failCreate = true
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pedido demonstrativo' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Janela indisponível no servidor')
    expect(screen.queryByRole('heading', { name: 'Pedido demonstrativo confirmado' })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmar pedido demonstrativo' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Alterar entrega' }))
    expect(screen.getByLabelText('Data de entrega fictícia (UTC)')).toBeInTheDocument()
  })
  it('does not show a saved confirmation if recovery API fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    render(<Checkout productId="" orderId="DEMO-missing" onConfirmed={vi.fn()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Nenhuma confirmação foi recebida')
    expect(screen.queryByText('Resumo confirmado')).not.toBeInTheDocument()
  })
  it('ignores a late availability response for the previous date', async () => {
    let resolveFirst!: (response: Response) => void
    const originalFetch = fetcher
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('date=2026-12-03')) return new Promise<Response>((resolve) => { resolveFirst = resolve })
      return originalFetch(url, init)
    }))
    render(<Checkout productId="prod-orbit" onConfirmed={vi.fn()} />)
    await screen.findByLabelText('Data de entrega fictícia (UTC)')
    fireEvent.change(screen.getByLabelText('Data de entrega fictícia (UTC)'), { target: { value: '2026-12-03' } })
    fireEvent.change(screen.getByLabelText('Data de entrega fictícia (UTC)'), { target: { value: '2026-12-06' } })
    await screen.findByText('Nenhuma janela disponível nesta data. Escolha outra data para continuar.')
    resolveFirst(new Response(JSON.stringify(getDeliveryAvailability('2026-12-03', now))))
    await waitFor(() => expect(screen.queryByRole('radio')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Continuar para resumo' })).toBeDisabled()
  })
})
