# COCKPIT STORE 360

Demo full-stack e-commerce storefront ("COCKPIT STORE 360") built with TanStack
Start + SQLite (`better-sqlite3`). Dark-only single page: hero, product catalog,
an order-tracking "antes/depois" demo, and the AI Cockpit flow. A fictional demo
for pre-sales and training — not an official product.

## Scripts

```bash
npm ci                 # install deps from the lockfile
npm run generate-routes # tsr generate -> src/routeTree.gen.ts
npm run dev            # Vite dev server on http://localhost:5000
npm run build          # production build: client + SSR + API (dist/)
npm start              # Express: /api, static client assets and TanStack SSR
npm test               # vitest run
npm run typecheck      # tsc --noEmit
```

In the sandbox with npm 11, if native install scripts are disabled, run
`npm rebuild better-sqlite3 esbuild --dangerously-allow-all-scripts` after
`npm ci`. Production routes are rendered by the built TanStack SSR handler;
there is no `dist/client/index.html` fallback.

## API

The API is defined once in `src/server/db.ts` and served by both the dev Vite
plugin (`src/server/apiPlugin.ts`) and the production Express router
(`src/server/index.ts`), so behavior is identical in dev and prod.

- `GET /api/products` — 3 seeded products (Orbit, Pulse, Wave; `created_at ASC`).
- `GET /api/orders/:id` — order + events; `404` with a pt-BR not-found message.
- `POST /api/orders/:id/advance` — advances `current_step`, wrapping to 0 at the end.
- `POST /api/reset-seed` — re-seeds, returns `{ success, products, order }` when
  no checkout confirmation exists; otherwise returns JSON `409` and preserves
  all orders, events, products and confirmation snapshots.
- `GET /api/checkout/windows?date=YYYY-MM-DD` — deterministic fictitious windows.
- `POST /api/checkout/orders` — `{ productId, date, windowId }`; validates against
  SQLite products and demo windows, calculates one-unit price on the server and
  atomically persists an order, event and confirmation snapshot (`201`; invalid
  input `400`). No localStorage fallback creates an order.
- `GET /api/checkout/orders/:id` — persisted order and demo confirmation (`404`
  when absent). Both checkout adapters use `src/server/checkoutApi.ts`.

SQLite lives at `data/store.db` (gitignored, seeded on first run).

## Checkout demonstrativo

Escolha “Simular pedido” no catálogo para abrir `/checkout?product=…`. A jornada
tem entrega, resumo e confirmação simulada; `/checkout?order=…` recupera o pedido
após recarregar, diretamente da API. O pedido original CS-2048 e seus caches
permanecem separados. A tabela aditiva `checkout_confirmations` guarda data,
identificador e label da janela e prévia de e-mail junto ao novo pedido.

Regra **fictícia**, explicitada na UI: de amanhã até os próximos 30 dias, no
calendário UTC; domingo sem opções, sábado 9h–12h, segunda a sexta 9h–12h e
14h–18h. Alterar a data limpa a janela; sem opções ou com falha da API não há
avanço. O servidor revalida a seleção ao confirmar.

O destinatário fixo `cliente@exemplo.invalid` é fictício: não coletamos PII e não
enviamos e-mail, cobramos pagamento ou realizamos entrega. Capacidade, horários,
regiões, pagamento, notificações reais e autenticação são decisões futuras de
negócio, não políticas implementadas por esta demonstração. O endpoint legado
`/api/reset-seed` recusa o reset (`409`) quando há confirmações de checkout,
preservando todos os dados. Sem confirmações, mantém o reset destrutivo original;
não o use em bases cujos dados legados devam ser preservados.

The original static mockup is kept for reference at `docs/Cockpit_Store_360.html`.
