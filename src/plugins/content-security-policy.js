import { randomBytes } from 'node:crypto'

const govukFrontendInlineScriptHash = "'sha256-GUQ5ad8JK5KmEWmROf3LZd9ge94daqNvd8xy9YS1iDw='"

const newNonce = () => randomBytes(16).toString('hex')

const newNonces = () => ({ scriptNonce: newNonce(), styleNonce: newNonce() })

const policyWith = ({ scriptNonce, styleNonce }) => [
  "base-uri 'self'",
  "connect-src 'self'",
  "default-src 'none'",
  "font-src 'self'",
  "form-action 'self' *",
  "frame-ancestors 'self'",
  "img-src 'self'",
  "manifest-src 'self'",
  `script-src 'self' ${govukFrontendInlineScriptHash} 'nonce-${scriptNonce}'`,
  `style-src 'self' 'nonce-${styleNonce}'`,
  "worker-src 'self'"
].join(';')

const headersOf = (response) =>
  response.isBoom ? response.output.headers : response.headers

const mayHoldHtml = (response) => {
  const contentType = headersOf(response)['content-type']
  return !contentType || contentType === 'text/html'
}

const giveRequestNonces = (request, h) => {
  request.plugins.contentSecurityPolicy = newNonces()
  return h.continue
}

const passNonceToView = (response, nonce) => {
  response.source.context = { nonce, ...response.source.context }
}

const setPolicyOnHtmlResponses = (request, h) => {
  const response = request.response
  if (request.method === 'options' || !mayHoldHtml(response)) {
    return h.continue
  }
  const nonces = request.plugins.contentSecurityPolicy ?? newNonces()
  headersOf(response)['Content-Security-Policy'] = policyWith(nonces)
  if (response.variety === 'view') {
    passNonceToView(response, nonces.scriptNonce)
  }
  return h.continue
}

/**
 * Sets the stub's Content-Security-Policy header, with a fresh script and
 * style nonce for each request, on every response that is HTML or has no
 * content type yet, apart from OPTIONS requests. A view gets the script
 * nonce as `nonce` in its context.
 * @satisfies {import('@hapi/hapi').Plugin}
 */
export const contentSecurityPolicy = {
  plugin: {
    name: 'content-security-policy',
    register (server) {
      server.ext('onPreHandler', giveRequestNonces)
      server.ext('onPreResponse', setPolicyOnHtmlResponses)
    }
  }
}
