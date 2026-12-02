import { useEffect, useRef, useState } from 'react'
import { checkoutService } from '../services/checkoutService'
import { DELIVERY_RULE, DEMO_DISCLAIMER, formatDeliveryDate } from '../services/delivery'
import type { CheckoutOrder, DeliveryAvailability, Product } from '../types/store'

const buttonClass = 'px-5 py-3 rounded-xl bg-[#ff633b] text-[#160c08] font-bold disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffb69d]'
const secondaryClass = 'px-5 py-3 rounded-xl border border-[#6c707a] font-bold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffb69d]'
const money = (amount: number) => amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível concluir a operação.'

export default function Checkout({ productId, orderId = '', onConfirmed }: {
  productId: string; orderId?: string; onConfirmed: (id: string) => void
}) {
  const [product, setProduct] = useState<Product | null>(null)
  const [order, setOrder] = useState<CheckoutOrder | null>(null)
  const [date, setDate] = useState('')
  const [windowId, setWindowId] = useState('')
  const [availability, setAvailability] = useState<DeliveryAvailability | null>(null)
  const [stage, setStage] = useState<'delivery' | 'summary' | 'confirmed'>('delivery')
  const [loading, setLoading] = useState(true)
  const [windowsLoading, setWindowsLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [windowError, setWindowError] = useState('')
  const [retry, setRetry] = useState(0)
  const [windowRetry, setWindowRetry] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const dateInput = useRef<HTMLInputElement>(null)
  const today = new Date()
  const utcToday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const minDate = new Date(utcToday + 86400000).toISOString().slice(0, 10)
  const maxDate = new Date(utcToday + 30 * 86400000).toISOString().slice(0, 10)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setProduct(null)
    setOrder(null)
    setStage('delivery')
    setDate('')
    setWindowId('')
    setAvailability(null)
    const load = orderId
      ? checkoutService.order(orderId).then((result) => {
          if (active) { setOrder(result); setStage('confirmed') }
        })
      : checkoutService.products().then((products) => {
          const selected = products.find((item) => item.id === productId)
          if (!selected) throw new Error('Selecione um produto disponível no catálogo para simular um pedido.')
          if (active) setProduct(selected)
        })
    load.catch((reason) => { if (active) setError(errorMessage(reason)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [productId, orderId, retry])

  useEffect(() => {
    if (!date) return
    let active = true
    setWindowsLoading(true)
    setWindowError('')
    checkoutService.windows(date).then((result) => {
      if (active) setAvailability(result)
    }).catch((reason) => { if (active) setWindowError(errorMessage(reason)) })
      .finally(() => { if (active) setWindowsLoading(false) })
    return () => { active = false }
  }, [date, windowRetry])

  useEffect(() => { if (!loading) heading.current?.focus() }, [stage, loading])

  const selectedWindow = availability?.date === date
    ? availability.windows.find((item) => item.id === windowId) : undefined
  const canContinue = !!product && !!selectedWindow && !windowsLoading && !windowError

  function changeDate(value: string) {
    setDate(value)
    setWindowId('')
    setAvailability(null)
    setWindowError('')
    setError('')
    setWindowsLoading(!!value)
    setStage('delivery')
  }

  async function confirm() {
    if (!canContinue || !product || saving) return
    setSaving(true)
    setError('')
    try {
      const created = await checkoutService.create({ productId: product.id, date, windowId })
      setOrder(created)
      setStage('confirmed')
      onConfirmed(created.id)
    } catch (reason) {
      setError(errorMessage(reason))
    } finally { setSaving(false) }
  }

  return (
    <main className="max-w-[960px] mx-auto px-4 sm:px-8 py-12" aria-busy={loading || saving}>
      <a href="/#colecao" className="text-[#ffb69d] underline">Voltar ao catálogo</a>
      <p className="mt-6 text-[#ff916c] text-xs uppercase tracking-widest font-bold">Checkout demonstrativo · 1 unidade</p>
      <h1 ref={heading} tabIndex={-1} className="text-3xl sm:text-4xl font-extrabold mt-3 mb-4 break-words">
        {stage === 'confirmed' ? 'Pedido demonstrativo confirmado' : stage === 'summary' ? 'Resumo do pedido' : 'Escolha a entrega fictícia'}
      </h1>
      <p className="text-[#c0c2c7] mb-6">{DEMO_DISCLAIMER}</p>
      <ol aria-label="Etapas do checkout" className="flex flex-wrap gap-4 mb-6 text-sm text-[#c0c2c7]">
        {['delivery', 'summary', 'confirmed'].map((step, index) => (
          <li key={step} aria-current={stage === step ? 'step' : undefined} className={stage === step ? 'text-[#ffb69d] font-bold' : ''}>
            {index + 1}. {['Entrega', 'Resumo', 'Confirmação simulada'][index]}
          </li>
        ))}
      </ol>
      <div role="status" aria-live="polite">{loading ? 'Carregando dados do servidor…' : saving ? 'Criando pedido demonstrativo…' : ''}</div>
      {error && <div role="alert" className="border border-[#ff916c] rounded-xl p-4 my-4 text-[#ffb69d]">
        <p>{error}</p>
        {!product && !order && !loading && <button className={`${secondaryClass} mt-3`} onClick={() => setRetry((value) => value + 1)}>Tentar novamente</button>}
      </div>}

      {!loading && product && stage !== 'confirmed' && <section className="bg-[#121417] border border-[#292b2f] rounded-[21px] p-5 sm:p-8">
        <h2 className="text-xl font-bold mb-2">{product.name}</h2>
        <p className="text-[#c0c2c7] mb-6">1 unidade · {money(product.price)} · valor demonstrativo calculado pelo servidor na confirmação.</p>
        {stage === 'delivery' ? <form onSubmit={(event) => {
          event.preventDefault()
          if (canContinue) { setError(''); setStage('summary') }
        }}>
          <p id="delivery-rule" className="text-sm text-[#c0c2c7] leading-relaxed mb-5">{DELIVERY_RULE}</p>
          <label htmlFor="delivery-date" className="block font-bold mb-2">Data de entrega fictícia (UTC)</label>
          <input ref={dateInput} id="delivery-date" type="date" required min={availability?.minDate || minDate} max={availability?.maxDate || maxDate} value={date}
            onChange={(event) => changeDate(event.target.value)} aria-describedby="delivery-rule window-status"
            className="w-full sm:w-auto max-w-full bg-[#17191d] border border-[#6c707a] rounded-xl px-4 py-3 mb-5 focus-visible:outline-2 focus-visible:outline-[#ffb69d]" />
          <div id="window-status" role="status" aria-live="polite" className="mb-4 text-[#c0c2c7]">
            {windowsLoading ? 'Consultando janelas fictícias…' : !date ? 'Escolha uma data para consultar as opções.' : availability?.windows.length === 0 ? 'Nenhuma janela disponível nesta data. Escolha outra data para continuar.' : availability ? `${availability.windows.length} janela(s) disponível(is). Selecione uma opção.` : ''}
          </div>
          {windowError && <div role="alert" className="text-[#ffb69d] mb-4"><p>{windowError}</p><button type="button" className={`${secondaryClass} mt-3`} onClick={() => setWindowRetry((value) => value + 1)}>Consultar novamente</button></div>}
          {availability?.windows.length === 0 && <button type="button" className={`${secondaryClass} mb-5`} onClick={() => dateInput.current?.focus()}>Escolher outra data</button>}
          {!!availability?.windows.length && !windowsLoading && <fieldset className="mb-6"><legend className="font-bold mb-3">Janela de entrega fictícia</legend>
            <div className="grid sm:grid-cols-2 gap-3">{availability.windows.map((window) => <label key={window.id} className="flex items-center gap-3 border border-[#6c707a] rounded-xl p-4 cursor-pointer">
              <input type="radio" name="delivery-window" value={window.id} checked={windowId === window.id} onChange={() => setWindowId(window.id)} className="accent-[#ff633b]" />
              {window.label}
            </label>)}</div>
          </fieldset>}
          <button type="submit" className={buttonClass} disabled={!canContinue}>Continuar para resumo</button>
        </form> : <div>
          <h3 className="font-bold mb-3">Entrega selecionada</h3>
          <p className="mb-6">{formatDeliveryDate(date)} · {selectedWindow?.label}</p>
          <p className="mb-6 text-[#c0c2c7]">A confirmação de e-mail será apenas uma prévia para cliente@exemplo.invalid (destinatário fictício). Não coletamos dados pessoais.</p>
          <div className="flex flex-wrap gap-3"><button className={secondaryClass} disabled={saving} onClick={() => { setStage('delivery'); setError('') }}>Alterar entrega</button>
            <button className={buttonClass} disabled={saving || !canContinue} onClick={() => void confirm()}>{saving ? 'Confirmando…' : 'Confirmar pedido demonstrativo'}</button></div>
        </div>}
      </section>}

      {!loading && order && stage === 'confirmed' && <section className="bg-[#121417] border border-[#292b2f] rounded-[21px] p-5 sm:p-8 break-words">
        <h2 className="font-bold text-xl mb-4">Resumo confirmado</h2>
        <dl className="grid sm:grid-cols-[auto_1fr] gap-x-6 gap-y-3">
          <dt>Pedido</dt><dd>{order.id}</dd>
          <dt>Produto</dt><dd>{order.productName} · {order.quantity} unidade</dd>
          <dt>Total demonstrativo</dt><dd>{money(order.total)}</dd>
          <dt>Entrega fictícia</dt><dd>{formatDeliveryDate(order.delivery.date)} · {order.delivery.windowLabel}</dd>
        </dl>
        <a href={`/checkout?order=${encodeURIComponent(order.id)}`} className="inline-block my-6 text-[#ffb69d] underline">Link para recuperar esta confirmação</a>
        <section aria-label="Prévia de e-mail demonstrativa" className="border border-[#6c707a] rounded-xl p-4 sm:p-6">
          <h3 className="text-lg font-bold mb-4">Prévia de e-mail · DEMONSTRATIVA, não enviado</h3>
          <p className="mb-3">Destinatário: {order.confirmation.recipient}</p>
          <p className="mb-3">Assunto: {order.confirmation.subject}</p>
          <p className="text-[#c0c2c7] leading-relaxed">{order.confirmation.body}</p>
        </section>
      </section>}
    </main>
  )
}
