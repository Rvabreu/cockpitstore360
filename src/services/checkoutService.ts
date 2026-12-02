import type { CheckoutInput, CheckoutOrder, DeliveryAvailability, Product } from '../types/store'

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try { response = await fetch(url, init) } catch {
    throw new Error('Não foi possível acessar a API. Nenhuma confirmação foi recebida nesta tentativa.')
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(data?.error || 'Não foi possível concluir a operação. Tente novamente.')
  }
  return response.json() as Promise<T>
}

export const checkoutService = {
  products: () => request<Product[]>('/api/products'),
  windows: (date: string) => request<DeliveryAvailability>(`/api/checkout/windows?date=${encodeURIComponent(date)}`),
  create: (input: CheckoutInput) => request<CheckoutOrder>('/api/checkout/orders', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  }),
  order: (id: string) => request<CheckoutOrder>(`/api/checkout/orders/${encodeURIComponent(id)}`),
}
