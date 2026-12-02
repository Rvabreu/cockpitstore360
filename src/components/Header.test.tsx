import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import Header from './Header'

describe('Header navigation', () => {
  it('links to home sections from checkout rather than the current route', () => {
    window.history.replaceState({}, '', '/checkout?product=prod-orbit')
    try {
      render(<Header />)
      const links = [
        ['C COCKPIT STORE 360', '/#inicio'],
        ['Produtos', '/#colecao'],
        ['Meus pedidos', '/#pedidos'],
        ['Como evoluímos', '/#fluxo'],
      ]
      for (const [name, href] of links) {
        expect(screen.getByRole('link', { name })).toHaveAttribute('href', href)
        expect((screen.getByRole('link', { name }) as HTMLAnchorElement).pathname).toBe('/')
      }
    } finally {
      window.history.replaceState({}, '', '/')
    }
  })
})
