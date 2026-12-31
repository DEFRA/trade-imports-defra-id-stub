import { randomBytes } from 'node:crypto'

const pluginName = 'content-security-policy'

const newNonce = () => randomBytes(16).toString('hex')

const policyWith = (nonce) => [
  "base-uri 'self'",
  "connect-src 'self'",
  "default-src 'none'",
  "font-src 'self'",
  "form-action 'self' *",
  "frame-ancestors 'self'",
  "img-src 'self'",
  "manifest-src 'self'",
  `script-src 'self' 'sha256-GUQ5ad8JK5KmEWmROf3LZd9ge94daqNvd8xy9YS1iDw=' 'nonce-${nonce}'`,
  "style-src 'self'",
  "worker-src 'self'"
].join(';')

const headersOf = (response) =>
  response.isBoom ? response.output.headers : response.headers

const mayHoldHtml = (response) => {
  const contentType = headersOf(response)['content-type']
  return !contentType || contentType === 'text/html'
}

const attachNonce = (request, h) => {
  request.plugins[pluginName] = { nonce: newNonce() }
  return h.continue
}

const setPolicyOnHtmlResponses = (request, h) => {
  const { response } = request
  if (request.method === 'options' || !mayHoldHtml(response)) {
    return h.continue
  }
  const nonce = request.plugins[pluginName]?.nonce ?? newNonce()
  headersOf(response)['Content-Security-Policy'] = policyWith(nonce)
  if (response.variety === 'view') {
    response.source.context = { nonce, ...response.source.context }
  }
  return h.continue
}

/**
 * Sets the stub's Content-Security-Policy header, with a fresh script nonce,
 * on every response that is HTML or has no content type yet, apart from
 * OPTIONS requests. A rendered view gets the nonce as `nonce`.
 * @satisfies {import('@hapi/hapi').Plugin}
 */
export const contentSecurityPolicy = {
  plugin: {
    name: pluginName,
    register (server) {
      server.ext('onPreHandler', attachNonce)
      server.ext('onPreResponse', setPolicyOnHtmlResponses)
    }
  }
}
