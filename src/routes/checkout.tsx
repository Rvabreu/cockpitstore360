import { createFileRoute } from '@tanstack/react-router'
import Checkout from '../components/Checkout'

export const Route = createFileRoute('/checkout')({
  validateSearch: (search: Record<string, unknown>) => ({
    product: typeof search.product === 'string' ? search.product : '',
    order: typeof search.order === 'string' ? search.order : '',
  }),
  component: CheckoutPage,
})

function CheckoutPage() {
  const { product, order } = Route.useSearch()
  const navigate = Route.useNavigate()
  return <Checkout productId={product} orderId={order} onConfirmed={(id) => {
    void navigate({ search: { product: '', order: id }, replace: true })
  }} />
}
