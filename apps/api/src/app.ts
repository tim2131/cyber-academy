import express, { Router } from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import helmet from 'helmet'
import { pinoHttp } from 'pino-http'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { config } from './config'
import { pool } from './db/pool'
import { logger } from './lib/logger'
import { loadUser } from './middleware/auth'
import { csrfProtection } from './middleware/csrf'
import { errorHandler, notFoundHandler } from './middleware/error'
import { apiLimiter } from './middleware/rateLimit'
import { loadSandbox, requireSandbox } from './middleware/sandbox'
import { authRouter } from './routes/auth'
import { siteRouter } from './routes/site'
import { studentRouter } from './routes/student'
import { adminRouter } from './routes/admin'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', config.TRUST_PROXY)

  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => {
        const id = randomUUID()
        res.setHeader('x-request-id', id)
        return id
      },
      autoLogging: { ignore: (req) => req.url === '/api/health' },
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  )
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          workerSrc: ["'self'"],
          manifestSrc: ["'self'"],
          mediaSrc: ["'self'"],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: config.cookieSecure ? [] : null,
        },
      },
      strictTransportSecurity: config.cookieSecure ? { maxAge: 31536000, includeSubDomains: true } : false,
      crossOriginEmbedderPolicy: false,
    }),
  )
  if (config.cookieSecure) {
    app.use((req, res, next) => {
      if (req.secure || req.path === '/api/health') return next()
      res.redirect(308, 'https://' + req.get('host') + req.originalUrl)
    })
  }
  app.use(cors({ origin: config.corsOrigins, credentials: true }))
  app.use(express.json({ limit: '100kb' }))
  app.use(cookieParser())

  app.get('/api/health', async (_req, res) => {
    await pool.query('SELECT 1')
    res.json({ ok: true })
  })

  const api = Router()
  api.use(apiLimiter, loadSandbox, loadUser, csrfProtection)
  api.use(authRouter)
  const sbx = Router()
  sbx.use(requireSandbox)
  // 前台 → 後台 → 學員專區（學員路由整個要求學員身分，所以放最後）
  sbx.use(siteRouter)
  sbx.use('/admin', adminRouter)
  sbx.use(studentRouter)
  api.use(sbx)
  app.use('/api', api, notFoundHandler)

  // 正式環境：同一個伺服器提供前端，前後端同網域
  const dist = config.WEB_DIST ? resolve(config.WEB_DIST) : null
  if (dist && existsSync(join(dist, 'index.html'))) {
    app.use(
      express.static(dist, {
        index: false,
        maxAge: '1y',
        immutable: true,
        setHeaders: (res, path) => {
          // HTML、Service Worker、manifest 不能被長期快取，否則更新後使用者拿不到新版
          if (/\.(html|webmanifest)$|sw\.js$/.test(path)) res.setHeader('Cache-Control', 'no-cache')
        },
      }),
    )
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache')
      res.sendFile(join(dist, 'index.html'))
    })
  }
  app.use(errorHandler)
  return app
}
