import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import '../helpers/setup-server-mocks.js'

const { createServer } = await import('../../../src/server.js')

const nonceSource = "'nonce-([0-9a-f]{32})'"
const policyPattern = new RegExp([
  "^base-uri 'self'",
  "connect-src 'self'",
  "default-src 'none'",
  "font-src 'self'",
  "form-action 'self' \\*",
  "frame-ancestors 'self'",
  "img-src 'self'",
  "manifest-src 'self'",
  `script-src 'self' 'sha256-GUQ5ad8JK5KmEWmROf3LZd9ge94daqNvd8xy9YS1iDw=' ${nonceSource}`,
  `style-src 'self' ${nonceSource}`,
  "worker-src 'self'$"
].join(';'))

let server

describe('content security policy', () => {
  beforeEach(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterEach(async () => {
    await server.stop()
  })

  test('sets the policy on a page, with fresh script and style nonces, and the page script carries the script nonce', async () => {
    const first = await server.inject({ url: '/' })
    const second = await server.inject({ url: '/' })

    const [, scriptNonce, styleNonce] = first.headers['content-security-policy'].match(policyPattern)
    const [, secondScriptNonce] = second.headers['content-security-policy'].match(policyPattern)
    const pageScriptNonce = first.payload.match(/<script type="module" nonce="([^"]*)"/)[1]

    expect({
      pageScriptNonce,
      noncesDiffer: scriptNonce !== styleNonce,
      noncesChangePerRequest: scriptNonce !== secondScriptNonce
    }).toEqual({
      pageScriptNonce: scriptNonce,
      noncesDiffer: true,
      noncesChangePerRequest: true
    })
  })

  test('sets no policy on a response whose handler set a content type other than HTML', async () => {
    const response = await server.inject({ url: '/favicon.ico' })

    expect({
      contentType: response.headers['content-type'],
      policy: response.headers['content-security-policy']
    }).toEqual({
      contentType: 'image/x-icon',
      policy: undefined
    })
  })

  test('sets no policy on an OPTIONS request', async () => {
    const response = await server.inject({ method: 'OPTIONS', url: '/' })

    expect(response.headers['content-security-policy']).toBeUndefined()
  })
})
