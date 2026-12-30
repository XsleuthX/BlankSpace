// Single-process live sessions. Binary frames are opaque to this relay.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { WebSocketServer, WebSocket } from 'ws'

const token = () => randomBytes(24).toString('base64url')
const valid = (s) => typeof s === 'string' && /^[a-zA-Z0-9_-]{32}$/.test(s)
const MB = 1024 * 1024
export function roomServer({
  origin = 'https://blankspace-studio.onrender.com',
  grace = 120000,
  maxBytes = 8 * MB,
} = {}) {
  const rooms = new Map(),
    alive = new Set()
  let total = 0
  const server = createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      return res.end('{"ok":true}')
    }
    res.writeHead(404)
    res.end()
  })
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 2 * MB })
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/live' || req.headers.origin !== origin || wss.clients.size >= 128) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws))
  })
  function send(ws, data) {
    if (ws.readyState !== WebSocket.OPEN) return
    if (ws.bufferedAmount > 10 * MB) return ws.terminate()
    ws.send(Buffer.isBuffer(data) ? data : JSON.stringify(data))
  }
  function emit(room, data, except) {
    for (const ws of room.people.keys()) if (ws !== except) send(ws, data)
  }
  function roster(room) {
    emit(room, { t: 'people', people: [...room.people.values()] })
  }
  function finish(ws, reason) {
    send(ws, { t: 'ended', reason })
    ws.close(4001, reason)
  }
  function destroy(room, why = 'Session ended') {
    if (!rooms.delete(room.key)) return
    total -= room.size
    room.log.length = 0
    clearTimeout(room.expire)
    for (const ws of room.people.keys()) finish(ws, why)
    room.people.clear()
  }
  wss.on('connection', (ws) => {
    const id = token()
    let room,
      owner = false,
      frames = 0,
      since = Date.now()
    const deadline = setTimeout(() => ws.close(4002, 'Join timeout'), 10000)
    alive.add(ws)
    ws.on('pong', () => alive.add(ws))
    ws.on('error', () => ws.terminate())
    ws.on('message', (data, binary) => {
      if (ws.readyState !== WebSocket.OPEN) return
      if (Date.now() - since >= 1000) {
        frames = 0
        since = Date.now()
      }
      if (++frames > 100) return ws.close(4002, 'Slow down')
      if (binary) {
        if (!room || !room.people.has(ws) || data.length < 29 || (!owner && !room.log.length))
          return ws.close(4002, 'Invalid update')
        if (room.size + data.length > maxBytes || total + data.length > 64 * MB || room.log.length >= 30000)
          return destroy(room, 'Room full. Start a new session.')
        total += data.length
        room.size += data.length
        room.log.push(data)
        emit(room, data, ws)
        send(ws, { t: 'ack', seq: room.log.length })
        return
      }
      if (data.length > 2048) return ws.close(4002, 'Invalid message')
      let m
      try {
        m = JSON.parse(data.toString())
      } catch {
        return ws.close(4002, 'Invalid message')
      }
      if (!room) {
        if (!['start', 'join'].includes(m?.t) || typeof m.name !== 'string' || !m.name.trim())
          return ws.close(4002, 'Invalid join')
        if (m.t === 'start') {
          if (rooms.size >= 40 || total >= 60 * MB) return finish(ws, 'All rooms are busy')
          room = { key: token(), admin: token(), log: [], people: new Map(), size: 0, born: Date.now() }
          rooms.set(room.key, room)
          owner = true
        } else {
          const found = valid(m.key) && rooms.get(m.key)
          if (!found || !found.log.length) return finish(ws, 'Session expired or unavailable')
          if (found.people.size >= 8) return finish(ws, 'Room has eight people')
          room = found
          owner = room.admin === m.admin
        }
        clearTimeout(deadline)
        clearTimeout(room.expire)
        room.people.set(ws, { id, name: m.name.trim().slice(0, 30), owner })
        send(ws, { t: 'hello', id, key: room.key, admin: owner ? room.admin : undefined })
        for (const frame of room.log.slice(
          Number.isSafeInteger(m.after) && m.after >= 0 && m.after <= room.log.length ? m.after : 0,
        ))
          send(ws, frame)
        send(ws, { t: 'ready', seq: room.log.length })
        roster(room)
        return
      }
      if (m?.t === 'end' && owner) return destroy(room)
      if (m?.t === 'pointer' && room.people.has(ws)) {
        const peer = room.people.get(ws)
        const point =
          Number.isFinite(m.x) && Number.isFinite(m.y) && Math.max(Math.abs(m.x), Math.abs(m.y)) < 1e7
        Object.assign(peer, {
          x: point ? m.x : null,
          y: point ? m.y : null,
          view: ['canvas', 'map', 'mood', 'table'].includes(m.view) ? m.view : '',
          card: typeof m.card === 'string' ? m.card.slice(0, 150) : '',
        })
        emit(room, { t: 'pointer', peer }, ws)
      }
    })
    ws.on('close', () => {
      clearTimeout(deadline)
      alive.delete(ws)
      if (!room?.people.delete(ws)) return
      if (!room.people.size) room.expire = setTimeout(() => destroy(room), grace)
      else roster(room)
    })
  })
  const pulse = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.delete(ws)) ws.terminate()
      else if (ws.readyState === WebSocket.OPEN) ws.ping()
    }
    for (const room of rooms.values())
      if (Date.now() - room.born > 8 * 3600000) destroy(room, 'Session time limit')
  }, 20000)
  pulse.unref()
  server.on('close', () => {
    clearInterval(pulse)
    for (const room of rooms.values()) destroy(room)
    wss.close()
  })
  return server
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = roomServer({ origin: process.env.ROOM_ORIGIN })
  server.listen(Number(process.env.PORT || 4178), '0.0.0.0')
}
