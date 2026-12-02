import { createApiRouter } from './dist/api/index.js'
import handler from './dist/server/server.js'
import express from 'express'
import path from 'node:path'
import { Readable } from 'node:stream'

const app = express()
app.use('/api', createApiRouter())

const clientDist = path.resolve(process.cwd(), 'dist/client')
app.use(express.static(clientDist))

// Render TanStack Start routes using the built SSR entry (there is no index.html).
app.use(async (req, res, next) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.status(405).json({ error: 'Método não permitido.' })
    }
    const controller = new AbortController()
    res.on('close', () => {
      if (!res.writableEnded) controller.abort()
    })
    const request = new Request(new URL(req.originalUrl, `${req.protocol}://${req.get('host')}`), {
      method: req.method,
      headers: new Headers(req.headers),
      signal: controller.signal,
    })
    const response = await handler.fetch(request)
    res.status(response.status)
    response.headers.forEach((value, key) => res.setHeader(key, value))
    if (response.body) Readable.fromWeb(response.body).on('error', next).pipe(res)
    else res.end()
  } catch (error) {
    next(error)
  }
})

const PORT = process.env.PORT || 5000
app.listen(PORT, () => {
  console.log(`COCKPIT STORE 360 Production Server running on http://localhost:${PORT}`)
})
