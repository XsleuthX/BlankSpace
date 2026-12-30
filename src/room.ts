import { SharedPage } from './sharedPage'
import type { Board, Point, View } from './model'

export type Peer = {
  id: string
  name: string
  owner: boolean
  view?: View
  card?: string
  x?: number | null
  y?: number | null
}
export const colours = [
  '#7250db',
  '#1a8a71',
  '#cc483b',
  '#3467d4',
  '#ac4087',
  '#ae600f',
  '#4281a0',
  '#53622f',
]
export type RoomInfo = {
  state: 'Starting' | 'Live' | 'Reconnecting' | 'Ended'
  pending: number
  peers: Peer[]
  id: string
  url: string
  owner: boolean
  error?: string
}
export function invite(hash: string) {
  const match = /^#live=([\w-]{32})\.([\w-]{43})$/.exec(hash)
  return match ? { key: match[1], secret: match[2] } : null
}
const encode = (raw: Uint8Array) =>
  btoa(String.fromCharCode(...raw))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
const decode = (secret: string) =>
  Uint8Array.from(atob(secret.replaceAll('-', '+').replaceAll('_', '/')), (x) => x.charCodeAt(0))
export const makeKey = (secret: string) =>
  crypto.subtle.importKey('raw', decode(secret), 'AES-GCM', false, ['encrypt', 'decrypt'])
export async function seal(key: CryptoKey, update: Uint8Array) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new Uint8Array(update))
  const packet = new Uint8Array(12 + body.byteLength)
  packet.set(iv)
  packet.set(new Uint8Array(body), 12)
  return packet
}
export async function unseal(key: CryptoKey, packet: ArrayBuffer) {
  return new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: packet.slice(0, 12) }, key, packet.slice(12)),
  )
}
export const newSecret = () => encode(crypto.getRandomValues(new Uint8Array(32)))
export class Room {
  page = new SharedPage()
  info: RoomInfo = { state: 'Starting', peers: [], pending: 0, id: '', url: '', owner: false }
  socket?: WebSocket
  private key = ''
  private admin = ''
  private secret = ''
  private cipher!: CryptoKey
  private outbox: Uint8Array<ArrayBuffer>[] = []
  private sending = Promise.resolve()
  private connected = false
  private synced = false
  private sent = 0
  private closed = false
  private after = 0
  private failures = 0
  private retry?: ReturnType<typeof setTimeout>
  private last = 0
  private presence?: { view: View; card: string; point?: Point }
  constructor(
    private name: string,
    private status: (info: RoomInfo) => void,
    private incoming: () => void,
    private endpoint = 'wss://blankspace-live.onrender.com/live',
  ) {}
  async start(link: ReturnType<typeof invite>, seed?: Board) {
    try {
      this.secret = link?.secret || newSecret()
      this.cipher = await makeKey(this.secret)
      if (this.closed) return
      this.key = link?.key || ''
      this.info.owner = !link
      if (!link && seed) {
        this.page.seed(seed)
        const initial = this.page.snapshot()
        if (initial.length > 1_900_000 || seed.cards.length > 5000 || seed.edges.length > 12000)
          throw Error('Page too large. Share a smaller page.')
        this.queue(initial)
      }
      this.page.doc.on('update', (update: Uint8Array, origin: unknown) => {
        if (origin !== 'remote') this.queue(update)
      })
      this.connect()
    } catch (e) {
      this.end(e instanceof Error ? e.message : 'Unable to open this room.')
    }
  }
  private set(patch: Partial<RoomInfo>) {
    if (this.closed) return
    this.info = { ...this.info, ...patch }
    this.status(this.info)
  }
  private queue(update: Uint8Array) {
    if (update.length > 1_900_000 || this.info.pending >= 500)
      return this.end('Too many changes to sync. Export your page.')
    this.set({ pending: this.info.pending + 1 })
    this.sending = this.sending
      .then(async () => {
        const bytes = await seal(this.cipher, update)
        if (this.closed) return
        this.outbox.push(bytes)
        this.flush()
      })
      .catch(() => this.end('Could not send this change. Export the page.'))
  }
  private flush() {
    if (!this.connected || this.socket?.readyState !== WebSocket.OPEN) return
    while (this.sent < this.outbox.length) this.socket.send(this.outbox[this.sent++])
  }
  private connect() {
    if (this.closed) return
    const ws = (this.socket = new WebSocket(this.endpoint))
    ws.binaryType = 'arraybuffer'
    const deadline = setTimeout(() => {
      if (!this.connected) ws.close()
    }, 85000)
    ws.onopen = () =>
      ws.send(
        JSON.stringify({
          t: this.key ? 'join' : 'start',
          name: this.name,
          key: this.key,
          admin: this.admin,
          after: this.after,
        }),
      )
    let chain = Promise.resolve()
    ws.onmessage = (event) => {
      chain = chain
        .then(async () => {
          if (this.closed || this.socket !== ws) return
          if (typeof event.data !== 'string') {
            const update = await unseal(this.cipher, event.data)
            if (this.closed || this.socket !== ws) return
            this.page.receive(update)
            this.after++
            if (this.connected) this.incoming()
            return
          }
          const m = JSON.parse(event.data)
          if (m.t === 'ended') return this.end(m.reason)
          if (m.t === 'hello') {
            this.key = m.key
            this.admin = m.admin || ''
            this.set({ id: m.id, owner: !!m.admin })
          }
          if (m.t === 'ready') {
            clearTimeout(deadline)
            this.after = m.seq
            this.connected = true
            this.sent = 0
            this.failures = 0
            if (!this.info.owner || this.synced) this.incoming()
            this.synced = true
            if (m.seq > 0) this.live()
            this.flush()
          }
          if (m.t === 'ack') {
            this.sent--
            this.after = m.seq
            this.outbox.shift()
            this.set({ pending: this.info.pending - 1 })
            if (this.info.state !== 'Live') this.live()
          }
          if (m.t === 'people') this.set({ peers: m.people })
          if (m.t === 'pointer')
            this.set({ peers: this.info.peers.map((p) => (p.id === m.peer.id ? m.peer : p)) })
        })
        .catch(() => this.end('Could not read the shared page. Check the invitation.'))
    }
    ws.onclose = (event) => {
      clearTimeout(deadline)
      if (this.closed || ws !== this.socket) return
      this.socket = undefined
      this.connected = false
      if (event.code >= 4000 || ++this.failures > 9)
        return this.end(event.reason || 'Connection lost. Export your latest changes.')
      this.set({ state: 'Reconnecting', peers: [] })
      this.retry = setTimeout(() => this.connect(), Math.min(12000, 700 * 2 ** this.failures))
    }
  }
  private live() {
    this.set({
      state: 'Live',
      url: location.origin + location.pathname + '#live=' + this.key + '.' + this.secret,
    })
    if (this.presence) this.point(this.presence.view, this.presence.card)
  }
  point(view: View, card: string, point?: Point) {
    this.presence = { view, card, point }
    if (!this.connected || this.socket?.readyState !== WebSocket.OPEN) return
    if (point && Date.now() - this.last < 70) return
    this.last = Date.now()
    this.socket.send(JSON.stringify({ t: 'pointer', view, card, ...point }))
  }
  end(error?: string) {
    if (this.closed) return
    this.set({ state: 'Ended', url: '', peers: [], error })
    this.dispose()
  }
  dispose(endAll = false) {
    if (this.closed) return
    this.closed = true
    clearTimeout(this.retry)
    if (endAll && this.admin && this.socket?.readyState === WebSocket.OPEN) {
      const socket = this.socket
      socket.send('{"t":"end"}')
      setTimeout(() => socket.close(), 5000)
    } else this.socket?.close()
    this.page.dispose()
  }
}
