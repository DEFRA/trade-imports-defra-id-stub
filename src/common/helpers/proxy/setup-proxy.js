import { Agent as HttpAgent } from 'node:http'
import { Agent as HttpsAgent } from 'node:https'
import Wreck from '@hapi/wreck'
import { createLogger } from '../logging/logger.js'
import { config } from '../../../config/config.js'

/**
 * The Node agents that send HTTP and HTTPS calls through the proxy HTTP_PROXY
 * names, or none when it is not set.
 *
 * @returns {{ httpAgent: HttpAgent, httpsAgent: HttpsAgent } | undefined} the agents
 */
export function proxyAgents () {
  const proxyUrl = config.get('httpProxy')
  if (!proxyUrl) {
    return undefined
  }
  const proxyEnv = { HTTP_PROXY: proxyUrl, HTTPS_PROXY: proxyUrl }
  return {
    httpAgent: new HttpAgent({ proxyEnv }),
    httpsAgent: new HttpsAgent({ proxyEnv })
  }
}

/**
 * When HTTP_PROXY is set, sends every Wreck call in the process, Bell's
 * included, through that proxy.
 */
export function setupProxy () {
  const agents = proxyAgents()

  if (agents) {
    createLogger().info('Outbound calls use the HTTP proxy')
    Wreck.agents.http = agents.httpAgent
    Wreck.agents.https = agents.httpsAgent
  }
}
