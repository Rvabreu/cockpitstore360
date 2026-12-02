import type { DeliveryAvailability } from '../types/store'

export const DELIVERY_RULE = 'Demonstração: próximos 30 dias (calendário UTC), a partir de amanhã. Domingo sem opções; sábado das 9h às 12h; segunda a sexta das 9h às 12h ou das 14h às 18h. Não representa capacidade, horários ou regiões reais.'
export const DEMO_DISCLAIMER = 'Nenhum e-mail, pagamento ou envio real será realizado.'

export class CheckoutValidationError extends Error {}

export function getDeliveryAvailability(date: string, now = new Date()): DeliveryAvailability {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const minDate = new Date(today + 86400000).toISOString().slice(0, 10)
  const maxDate = new Date(today + 30 * 86400000).toISOString().slice(0, 10)
  const parsed = new Date(`${date}T00:00:00.000Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || date < minDate || date > maxDate) {
    throw new CheckoutValidationError('Escolha uma data válida entre amanhã e os próximos 30 dias (UTC).')
  }
  const day = parsed.getUTCDay()
  const windows = day === 0 ? [] : [{ id: 'morning', label: '9h às 12h (UTC · fictício)' }]
  if (day > 0 && day < 6) windows.push({ id: 'afternoon', label: '14h às 18h (UTC · fictício)' })
  return { date, minDate, maxDate, windows }
}

export function formatDeliveryDate(date: string): string {
  const [year, month, day] = date.split('-')
  return `${day}/${month}/${year}`
}
