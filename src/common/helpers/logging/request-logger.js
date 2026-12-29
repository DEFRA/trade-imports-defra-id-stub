import hapiPino from 'hapi-pino'
import { createLogger } from './logger.js'

export const requestLogger = {
  plugin: hapiPino,
  options: {
    instance: createLogger(),
    ignorePaths: ['/health']
  }
}
