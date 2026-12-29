import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import Wreck from '@hapi/wreck'
import { listenAsRecordingProxy } from '../../../../test-helpers/recording-proxy.js'
import { answerWithUrl, closeServer, listenOnFreePort } from '../../../../test-helpers/local-servers.js'

const bucket = 'trade-imports-defra-id-stub-data'

describe('outbound calls through a real proxy', () => {
  const originalWreckAgents = { ...Wreck.agents }
  let proxy
  let proxyUrl
  let requestLines
  let target
  let targetAddress

  const loadWithProxy = async (httpProxy, awsEndpoint = `http://${targetAddress}`) => {
    vi.stubEnv('HTTP_PROXY', httpProxy)
    vi.stubEnv('AWS_ENDPOINT_URL', awsEndpoint)
    vi.resetModules()
    const { setupProxy } = await import('../../../../../src/common/helpers/proxy/setup-proxy.js')
    setupProxy()
    return import('../../../../../src/data/s3.js')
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

  test('sends a Wreck call and an S3 call to the proxy and returns what the target answered', async () => {
    const { downloadS3File } = await loadWithProxy(proxyUrl)

    const { payload: wrecked } = await Wreck.get(`http://${targetAddress}/wrecked`, { json: true })
    const downloaded = await downloadS3File('client', 'people.json')

    expect({ wrecked, downloaded: JSON.parse(downloaded), requestLines }).toEqual({
      wrecked: { url: '/wrecked' },
      downloaded: { url: `/${bucket}/client/people.json?x-id=GetObject` },
      requestLines: [
        `GET http://${targetAddress}/wrecked`,
        `GET http://${targetAddress}/${bucket}/client/people.json?x-id=GetObject`
      ]
    })
  })

  test('sends an HTTPS Wreck call and an HTTPS S3 call to the proxy as tunnels to the host', async () => {
    const { downloadS3File } = await loadWithProxy(proxyUrl, `https://${targetAddress}`)

    await expect(Wreck.get(`https://${targetAddress}/wrecked`)).rejects.toThrow()
    await downloadS3File('client', 'people.json')

    expect(requestLines).toEqual([
      `CONNECT ${targetAddress}`,
      `CONNECT ${targetAddress}`
    ])
  })

  test('sends neither call to a proxy when HTTP_PROXY is not set, whatever the other proxy variables say', async () => {
    vi.stubEnv('http_proxy', proxyUrl)
    vi.stubEnv('HTTPS_PROXY', proxyUrl)
    vi.stubEnv('https_proxy', proxyUrl)
    const { downloadS3File } = await loadWithProxy('')

    await Wreck.get(`http://${targetAddress}/wrecked`)
    await downloadS3File('client', 'people.json')

    expect(requestLines).toEqual([])
  })
})
