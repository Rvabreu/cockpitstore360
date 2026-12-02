import { describe, expect, it } from 'vitest'
import { getDeliveryAvailability } from './delivery'

const now = new Date('2026-12-02T23:59:00Z')
describe('fictitious delivery rule (UTC)', () => {
  it('offers weekdays, Saturday morning, and no Sunday windows', () => {
    expect(getDeliveryAvailability('2026-12-03', now).windows.map((w) => w.id)).toEqual(['morning', 'afternoon'])
    expect(getDeliveryAvailability('2026-12-05', now).windows.map((w) => w.id)).toEqual(['morning'])
    expect(getDeliveryAvailability('2026-12-06', now).windows).toEqual([])
  })
  it.each(['', '2026-12-02', '2027-01-02', '2026-12-32', '2026-2-3', '2026-02-30'])('rejects invalid/out-of-range %s', (date) => {
    expect(() => getDeliveryAvailability(date, now)).toThrow('Escolha uma data válida')
  })
  it('exposes exact UTC bounds and allows last date', () => {
    expect(getDeliveryAvailability('2027-01-01', now)).toMatchObject({ minDate: '2026-12-03', maxDate: '2027-01-01' })
  })
})
