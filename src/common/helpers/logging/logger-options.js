import { ecsFormat } from '@elastic/ecs-pino-format'
import { getTraceId } from '@defra/hapi-tracing'
import { pino } from 'pino'
import { config } from '../../../config/config.js'

const logConfig = config.get('log')

const outputForFormat = {
  ecs: {
    options: () => ecsFormat({
      serviceVersion: config.get('serviceVersion'),
      serviceName: config.get('serviceName')
    }),
    destination: () => pino.destination(1)
  },
  'pino-pretty': {
    options: () => ({}),
    destination: () => pino.transport({ target: 'pino-pretty' })
  }
}

const logOutput = outputForFormat[logConfig.format]

export const loggerOptions = {
  enabled: logConfig.enabled,
  redact: {
    paths: logConfig.redact,
    remove: true
  },
  level: logConfig.level,
  ...logOutput.options(),
  nesting: true,
  mixin () {
    const mixinValues = {}
    const traceId = getTraceId()
    if (traceId) {
      mixinValues.trace = { id: traceId }
    }
    return mixinValues
  }
}

export const logDestination = logOutput.destination()
