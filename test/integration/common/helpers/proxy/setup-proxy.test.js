import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import Wreck from '@hapi/wreck'
import { listenAsRecordingProxy } from '../../../../test-helpers/recording-proxy.js'
import { answerWithUrl, closeServer, listenOnFreePort } from '../../../../test-helpers/local-servers.js'

describe('Wreck calls through a real proxy', () => {
  const originalWreckAgents = { ...Wreck.agents }
  let proxy
  let proxyUrl
  let requestLines
  let target
  let targetAddress

  const setupProxyWith = async (httpProxy) => {
    vi.stubEnv('HTTP_PROXY', httpProxy)
    vi.resetModules()
    const { setupProxy } = await import('../../../../../src/common/helpers/proxy/setup-proxy.js')
    setupProxy()
  }

  beforeAll(async () => {
    ({ proxy, proxyUrl, requestLines } = await listenAsRecordingProxy())
    target = await listenOnFreePort(answerWithUrl)
    targetAddress = `127.0.0.1:${target.address().port}`
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    Object.assign(Wreck.agents, originalWreckAgents)
    requestLines.length = 0
  })

  afterAll(async () => {
    await closeServer(target)
    await closeServer(proxy)
  })

  test('sends a Wreck call to the proxy and returns what the target answered', async () => {
    await setupProxyWith(proxyUrl)

    const { payload } = await Wreck.get(`http://${targetAddress}/wrecked`, { json: true })

    expect({ payload, requestLines }).toEqual({
      payload: { url: '/wrecked' },
      requestLines: [`GET http://${targetAddress}/wrecked`]
    })
  })

  test('sends an HTTPS Wreck call to the proxy as a tunnel to the host', async () => {
    await setupProxyWith(proxyUrl)

    await expect(Wreck.get(`https://${targetAddress}/wrecked`)).rejects.toThrow()

    expect(requestLines).toEqual([`CONNECT ${targetAddress}`])
  })

  test('sends no call to a proxy when HTTP_PROXY is not set, whatever the other proxy variables say', async () => {
    vi.stubEnv('http_proxy', proxyUrl)
    vi.stubEnv('HTTPS_PROXY', proxyUrl)
    vi.stubEnv('https_proxy', proxyUrl)
    await setupProxyWith('')

    await Wreck.get(`http://${targetAddress}/wrecked`)

    expect(requestLines).toEqual([])
  })
})
