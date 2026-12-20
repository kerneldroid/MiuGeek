// Read bounded public JSON from fixed endpoints chosen by the caller.
async function readPublicJSON(response, {maxBytes, signal}) {
  if (signal?.aborted) throw signal.reason
  if (!response.ok || response.redirected || !response.body ||
      !/^application\/(?:json|[a-z0-9.+-]+\+json)(?:\s*;|$)/i.test(response.headers.get('content-type') || '') ||
      Number(response.headers.get('content-length')) > maxBytes) {
    if (response.body && !response.body.locked) void response.body.cancel().catch(() => {})
    throw Error('Unexpected JSON response')
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', {fatal:true})
  let bytes = 0, text = '', ended = false
  const cancel = () => { void reader.cancel().catch(() => {}) }
  signal?.addEventListener('abort', cancel, {once:true})
  try {
    for (;;) {
      const {done,value} = await reader.read()
      if (signal?.aborted) throw signal.reason
      if (done) { ended = true; break }
      bytes += value.byteLength
      if (bytes > maxBytes) throw Error('JSON response too large')
      text += decoder.decode(value, {stream:true})
    }
    return JSON.parse(text + decoder.decode())
  } finally {
    signal?.removeEventListener('abort', cancel)
    if (!ended) cancel()
    reader.releaseLock()
  }
}
export { readPublicJSON }
