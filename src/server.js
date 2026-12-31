import path from 'node:path'
import Hapi from '@hapi/hapi'
import Joi from 'joi'
import Bell from '@hapi/bell'
import Cookie from '@hapi/cookie'
import { Engine as CatboxRedis } from '@hapi/catbox-redis'
import { contentSecurityPolicy } from './plugins/content-security-policy.js'
import { headers } from './plugins/headers.js'
import { faults } from './plugins/faults.js'
import { latency } from './plugins/latency.js'
import { router } from './plugins/router.js'
import { session } from './plugins/session.js'
import { config } from './config/config.js'
import { stopOnShutdownSignals } from './common/helpers/graceful-stop.js'
import { catchAll } from './common/helpers/errors.js'
import { nunjucksConfig } from './config/nunjucks/nunjucks.js'
import { setupProxy } from './common/helpers/proxy/setup-proxy.js'
import { requestTracing } from './common/helpers/request-tracing.js'
import { requestLogger } from './common/helpers/logging/request-logger.js'
import { secureContext } from './common/helpers/secure-context/secure-context.js'
import { initializeAuth } from './auth/initialize.js'
import { entra } from './plugins/entra.js'
import { buildRedisClient } from './common/helpers/redis-client.js'

export async function createServer () {
  setupProxy()
  initializeAuth()

  const entraEnabled = config.get('entra.enabled')

  const serverOptions = {
    host: config.get('host'),
    port: config.get('port'),
    routes: {
      validate: {
        options: {
          abortEarly: false,
          allowUnknown: true,
          stripUnknown: true
        }
      },
      files: {
        relativeTo: path.resolve(config.get('root'), '.public')
      },
      security: {
        hsts: {
          maxAge: 31536000,
          includeSubDomains: true,
          preload: true
        },
        xss: 'enabled',
        noSniff: true,
        xframe: true
      }
    },
    router: {
      stripTrailingSlash: true
    },
    state: {
      strictHeader: false
    }
  }

  if (entraEnabled) {
    serverOptions.cache = {
      name: 'redis',
      engine: new CatboxRedis({ client: buildRedisClient(config.get('redis')) })
    }
  }

  const server = Hapi.server(serverOptions)

  if (entraEnabled) {
    server.app.cache = server.cache({
      cache: 'redis',
      segment: 'session',
      expiresIn: config.get('redis.ttl')
    })
  }

  server.validator(Joi)

  const plugins = [
    requestLogger,
    requestTracing,
    latency,
    faults,
    secureContext,
    stopOnShutdownSignals,
    nunjucksConfig,
    contentSecurityPolicy,
    headers,
    router,
    session
  ]

  if (entraEnabled) {
    plugins.unshift(Bell, Cookie, entra)
  }

  await server.register(plugins)

  server.ext('onPreResponse', catchAll)

  return server
}
