import { endpointFor } from '../../widget-api/schema.js'
const maxResponseBytes = 64 * 1024
const requestTimeout = 8000
function problem(code) { const error = new Error(code); error.code = code; return error }

// Private host boundary: neither recipes nor public JS helpers can initiate this request.
async function readWidgetData(source, { approvedEndpoint, signal, fetchImpl = fetch } = {}) {
  const url = endpointFor(source)
  if (url !== approvedEndpoint) throw problem('widgetNoApproval')
  if (signal?.aborted) throw problem('widgetNetworkError')
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, requestTimeout)
  let response, reader, complete = false
  try {
    try {
      response = await fetchImpl(url, {
        method: 'GET', mode: 'cors', credentials: 'omit', redirect: 'error', cache: 'no-store',
        referrerPolicy: 'no-referrer', signal: controller.signal, headers: { Accept: 'application/json' },
      })
    } catch { throw problem('widgetNetworkError') }
    if (controller.signal.aborted || !response.ok || response.redirected || (response.url && response.url !== url))
      throw problem('widgetNetworkError')
    if (!/^application\/(?:json|[a-z0-9.+-]+\+json)(?:\s*;|$)/i.test(response.headers.get('content-type') || ''))
      throw problem('widgetBadResponse')
    if (Number(response.headers.get('content-length') || 0) > maxResponseBytes || !response.body)
      throw problem('widgetBadResponse')
    reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8', { fatal: true })
    let text = '', size = 0
    while (true) {
      const { value, done } = await reader.read()
      if (controller.signal.aborted) throw problem('widgetNetworkError')
      if (done) { complete = true; break }
      size += value.byteLength
      if (size > maxResponseBytes) throw problem('widgetBadResponse')
      text += decoder.decode(value, { stream: true })
    }
    const json = JSON.parse(text + decoder.decode())
    if (!json || typeof json !== 'object') throw problem('widgetBadResponse')
    return json
  } catch (cause) {
    throw cause?.code === 'widgetNetworkError' ? cause :
      problem(controller.signal.aborted ? 'widgetNetworkError' : 'widgetBadResponse')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
    if (!complete) {
      // Drop unread data even when a response is rejected on headers alone.
      // Do not delay cancellation waiting for the underlying stream to acknowledge it.
      const pending = reader ? reader.cancel() : response?.body?.cancel()
      pending?.catch(() => {})
    }
    reader?.releaseLock()
    abort()
  }
}
export { maxResponseBytes, readWidgetData }
