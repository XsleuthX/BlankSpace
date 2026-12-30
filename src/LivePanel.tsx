import { useState } from 'react'
import { Users, X, Copy, Check, MousePointer2, Link2, Radio } from 'lucide-react'
import { colours, type RoomInfo, type Peer, invite } from './room'
import type { Card, View, Point } from './model'
import './live.css'

export function LiveButton({
  room,
  open,
  disabled,
}: {
  room?: RoomInfo
  open: () => void
  disabled: boolean
}) {
  return (
    <button
      className={'liveButton ' + (room?.state === 'Live' ? 'on' : '')}
      disabled={disabled}
      title={room ? 'Manage live session' : 'Share this page'}
      onClick={open}
    >
      {room ? (
        <>
          <i />
          {room.state === 'Live' && room.pending ? 'Syncing' : room.state} · {room.peers.length}
        </>
      ) : (
        <>
          <Users size={17} />
          Share
        </>
      )}
    </button>
  )
}

type Props = {
  info?: RoomInfo
  incoming: boolean
  count: number
  title: string
  close: () => void
  join: (name: string, link: ReturnType<typeof invite>) => void
  stop: (end: boolean) => void
  locate: (id: string) => void
}
export function LivePanel({ info, incoming, count, title, close, join, stop, locate }: Props) {
  const [name, setName] = useState(''),
    [copied, copy] = useState(''),
    [confirm, ask] = useState(false)
  const [paste, setPaste] = useState(false),
    [address, setAddress] = useState('')
  const link = incoming
    ? invite(location.hash)
    : paste && address.trim().startsWith(location.origin + location.pathname + '#live=')
      ? invite(address.trim().slice(address.indexOf('#')))
      : null
  const joining = incoming || paste
  const connected = info?.state === 'Live'
  const intro = !info || info.state === 'Ended'
  function leave() {
    if (!confirm) {
      ask(true)
      return
    }
    stop(!!info?.owner && connected)
  }
  return (
    <div
      className="liveShade"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section className="livePanel" role="dialog" aria-modal="true" aria-label="Live collaboration">
        <header>
          <span>
            <Radio size={17} /> LIVE COLLABORATION
          </span>
          <button title="Close sharing" onClick={close}>
            <X size={19} />
          </button>
        </header>
        {intro ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if ((paste || name.trim()) && (!joining || link)) join(name.trim(), link)
            }}
          >
            <h2>{joining ? 'Join a shared page' : 'Share this page'}</h2>
            {info?.error && (
              <p role="alert">
                {info.error} {info.pending ? 'Some changes were not sent.' : ''}
              </p>
            )}
            {!joining ? (
              <>
                <strong>
                  {title} · {count} cards
                </strong>
                <p>
                  Anyone with the link can edit and export this page. Cards, links, text and layout are
                  shared, including hidden cards. Changes save to your local page.
                </p>
              </>
            ) : (
              <p>
                Use an invitation from a trusted teammate. You can edit the page together. Export a copy
                before closing this tab.
              </p>
            )}
            {paste && (
              <label>
                Editor link
                <input
                  type="url"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Paste the link from BlankSpace"
                />
              </label>
            )}
            {!paste && (
              <label>
                Display name
                <input
                  maxLength={30}
                  value={name}
                  autoFocus
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  autoComplete="off"
                />
              </label>
            )}
            <div className="liveNotice">
              Names and cursor positions are visible to the relay. Local files, private chats, API settings
              and other pages stay on your device. Linked media may load from its host. Up to 8 editors. A
              room lasts up to 8 hours and ends if the server restarts.
            </div>
            <button
              className="primary"
              type="submit"
              disabled={(!paste && !name.trim()) || (joining && !link)}
            >
              <Users size={17} />
              {paste ? 'Open invitation in a new tab' : joining ? 'Join live page' : 'Start live session'}
            </button>
            {!incoming && (
              <button type="button" onClick={() => setPaste(!paste)}>
                <Link2 size={15} />
                {paste ? 'Start my own session' : 'Join with a link'}
              </button>
            )}
          </form>
        ) : (
          <>
            <h2>{connected ? 'Editing together' : info.state + '…'}</h2>
            {!connected && (
              <p role="status">
                The free server can take a minute to wake up. Your work stays in this tab.
              </p>
            )}
            {connected && (
              <>
                <p>
                  {info.pending ? 'Sending your changes…' : 'Up to date'} · {info.peers.length} of 8 online
                </p>
                <div className="liveList">
                  {info.peers.map((p, i) => (
                    <button
                      key={p.id}
                      disabled={p.id === info.id || !p.card}
                      onClick={() => p.card && locate(p.card)}
                    >
                      <span style={{ background: colours[i] }}>{Array.from(p.name)[0]}</span>
                      <b>
                        {p.name}
                        {p.id === info.id ? ' (you)' : ''}
                      </b>
                      <small>
                        {p.owner ? 'Host · ' : ''}
                        {p.view || 'online'}
                      </small>
                    </button>
                  ))}
                </div>
                {info.owner && (
                  <>
                    <label>
                      Editor link
                      <input value={info.url} readOnly onFocus={(e) => e.target.select()} />
                    </label>
                    <button
                      className="primary"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(info.url)
                          copy('Link copied')
                        } catch {
                          copy('Select and copy the link above')
                        }
                      }}
                    >
                      {copied ? <Check size={16} /> : <Copy size={16} />}
                      {copied || 'Copy editor link'}
                    </button>
                  </>
                )}
                <div className="liveNotice">
                  This room is temporary.{' '}
                  {info.owner
                    ? 'This page saves locally. End the session to disable the link.'
                    : 'Export a copy to keep it. You can select a teammate above to find their card.'}{' '}
                  Sessions end after eight hours or a server restart.
                </div>
              </>
            )}
            {confirm && (
              <p>
                {info.owner && connected
                  ? 'Disconnect everyone and disable this link?'
                  : 'Disconnect from this room?'}{' '}
                {info.pending ? 'Unsent changes may be lost.' : ''}
              </p>
            )}
            <footer>
              <button onClick={confirm ? () => ask(false) : close}>
                {confirm ? 'Cancel' : 'Back to page'}
              </button>
              <button className="liveEnd" onClick={leave}>
                {confirm
                  ? 'Confirm'
                  : info.owner && connected
                    ? 'End for everyone'
                    : connected
                      ? 'Leave session'
                      : 'Disconnect'}
              </button>
            </footer>
          </>
        )}
      </section>
    </div>
  )
}
export function Pointers({
  people,
  view,
  find,
}: {
  people: Peer[]
  view: View
  find: (id: string) => Card | undefined
}) {
  return (
    <>
      {people.map((p, i) => {
        if (!p.id || p.view !== view) return null
        const c = p.card && find(p.card)
        return (
          <div key={p.id} className="livePeer" style={{ color: colours[i] }}>
            {c && (
              <div className="liveOutline" style={{ left: c.x, top: c.y, width: c.w, height: c.h }}>
                <span style={{ background: colours[i] }}>{p.name}</span>
              </div>
            )}
            {p.x != null && p.y != null && (
              <div className="liveCursor" style={{ left: p.x, top: p.y }}>
                <MousePointer2 size={19} fill={colours[i]} stroke="white" />
                <span style={{ background: colours[i] }}>{p.name}</span>
              </div>
            )}
          </div>
        )
      })}
    </>
  )
}
export type Presence = { people: Peer[]; move: (point?: Point) => void }
