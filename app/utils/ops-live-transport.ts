import { openOpsLiveSource, type OpsLiveEvent } from './ops-live-source'

export function subscribeToOpsLive(session: string | undefined, receive: (event: OpsLiveEvent) => void) {
  if (!session || typeof SharedWorker === 'undefined') return openOpsLiveSource(session, receive)

  let worker: SharedWorker
  try {
    worker = new SharedWorker(new URL('../workers/ops-live.ts', import.meta.url), {
      name: 'ops-desk-live',
      type: 'module',
    })
  } catch {
    return openOpsLiveSource(session, receive)
  }

  let closed = false
  let direct: (() => void) | undefined
  const startup = setTimeout(fallback, 3_000)
  function releaseWorker() {
    clearTimeout(startup)
    worker.removeEventListener('error', fallback)
    worker.port.postMessage({ type: 'unsubscribe' })
    worker.port.close()
  }
  function fallback() {
    if (closed || direct) return
    releaseWorker()
    direct = openOpsLiveSource(session, receive)
  }

  worker.addEventListener('error', fallback)
  worker.port.addEventListener('messageerror', fallback)
  worker.port.addEventListener('message', (message: MessageEvent<OpsLiveEvent | { type: 'subscribed' }>) => {
    if (closed || direct) return
    if (message.data.type === 'subscribed') clearTimeout(startup)
    else receive(message.data)
  })
  worker.port.start()
  worker.port.postMessage({ type: 'subscribe', session })
  return () => {
    closed = true
    if (direct) direct()
    else releaseWorker()
  }
}
