import { openOpsLiveSource } from '../utils/ops-live-source'

type ClientRequest = { type: 'subscribe', session: string } | { type: 'unsubscribe' }
interface Subscription {
  ports: Set<MessagePort>
  resetReceived: boolean
  close: () => void
}

const sessions = new Map<string, Subscription>()
const worker = globalThis as unknown as {
  addEventListener(type: 'connect', handler: (event: MessageEvent) => void): void
}

function openSession(session: string) {
  const group: Subscription = { ports: new Set(), resetReceived: false, close: () => {} }
  group.close = openOpsLiveSource(session, event => {
    if (event.type === 'reset') group.resetReceived = true
    for (const port of group.ports) port.postMessage(event)
  }, () => { group.resetReceived = false })
  sessions.set(session, group)
  return group
}

worker.addEventListener('connect', event => {
  const port = event.ports[0]
  if (!port) return
  let session: string | undefined

  const unsubscribe = () => {
    if (!session) return
    const group = sessions.get(session)
    group?.ports.delete(port)
    if (group && !group.ports.size) {
      group.close()
      sessions.delete(session)
    }
    session = undefined
  }

  port.addEventListener('message', (message: MessageEvent<ClientRequest>) => {
    if (message.data.type === 'unsubscribe') {
      unsubscribe()
      port.close()
      return
    }
    if (message.data.type !== 'subscribe' || !message.data.session || session) return
    session = message.data.session
    const group = sessions.get(session) ?? openSession(session)
    group.ports.add(port)
    port.postMessage({ type: 'subscribed' })
    if (group.resetReceived) port.postMessage({ type: 'reset' })
  })
  port.addEventListener('close', unsubscribe)
  port.start()
})
