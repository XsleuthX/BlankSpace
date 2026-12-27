import { useEffect, useRef, useState } from 'react'
import { Check, GitBranch, LoaderCircle, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react'
import {
  connectAI,
  currentAI,
  disconnectAI,
  listProviders,
  localServerAvailable,
  providerNames,
  type Model,
  type Provider,
} from './ai'
import './ai-settings.css'

export function AISettings({ onChange }: { onChange: (label: string) => void }) {
  const local = localServerAvailable()
  const [active, select] = useState(currentAI)
  const hosted = typeof location !== 'undefined' && location.protocol === 'https:'
  const [url, setUrl] = useState(active?.base || '')
  const [token, setToken] = useState('')
  const [choices, update] = useState<Model[]>([])
  const [id, pick] = useState<Provider>(active?.id || 'openai')
  const [busy, setBusy] = useState<'' | 'list' | 'test'>('')
  const [message, tell] = useState('')
  const [failure, setFailure] = useState(false)
  const task = useRef<AbortController | null>(null)
  const choice = choices.find((p) => p.id === id)

  function clear() {
    task.current?.abort()
    update([])
    setBusy('')
    tell('')
    setFailure(false)
  }

  async function check(action: 'test' | 'list') {
    task.current?.abort()
    const controller = new AbortController()
    task.current = controller
    const server = hosted ? (active ? null : { base: url, token }) : { base: '', token: '' }
    setBusy(action)
    setFailure(false)
    tell('')
    try {
      if (action === 'list') {
        const list = await listProviders(server, controller.signal)
        if (controller.signal.aborted) return
        update(list)
        pick(list.find((p) => p.id === id)?.id || list[0]?.id || 'openai')
        if (!list.length) tell('No providers configured. Restart with an API key or a local model.')
      } else if (choice) {
        const label = await connectAI(server, choice, controller.signal)
        if (controller.signal.aborted) return
        select(currentAI())
        onChange(label)
        tell('Connected. You will review the selected text before sending a prompt.')
        if (hosted) setToken('')
      }
    } catch (error) {
      if (controller.signal.aborted) return
      setFailure(true)
      tell(error instanceof Error ? error.message : 'Unable to connect.')
    } finally {
      if (!controller.signal.aborted) setBusy('')
    }
  }

  useEffect(() => {
    if (local || (hosted && active)) void check('list')
    return () => task.current?.abort()
  }, [hosted])

  return (
    <section className="ai-settings" aria-label="Workflow planner">
      <h3>Workflow planner</h3>
      <button
        className={'option' + (!active ? ' active' : '')}
        aria-pressed={!active}
        onClick={() => {
          clear()
          disconnectAI()
          select(undefined)
          setToken('')
          onChange('')
          if (local) void check('list')
        }}
      >
        <GitBranch />
        <span>
          Local rules<small>Offline layouts, outlines and exports</small>
        </span>
        {!active && <Check />}
      </button>
      {active && (
        <div className="ai-enabled">
          <ShieldCheck size={18} />
          <span>
            {providerNames[active.id]} · {active.model}
            <small>{active.base || 'This computer'} · Select Local rules to disconnect</small>
          </span>
        </div>
      )}
      <div className="ai-panel">
        <div className="ai-row">
          <strong>
            <Sparkles size={16} /> AI connection
          </strong>
        </div>
        {hosted && !active && (
          <>
            {!local && (
              <small>
                Connect to your own BlankSpace server. For a local setup on Windows, open
                Start-with-OpenAI.cmd from the project folder.
              </small>
            )}
            <label>
              Server address
              <input
                type="url"
                disabled={!!busy}
                value={url}
                placeholder="https://your-server.example"
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => {
                  clear()
                  setUrl(e.target.value)
                  setToken('')
                }}
              />
            </label>
            <label>
              BlankSpace access token
              <input
                type="password"
                disabled={!!busy}
                autoComplete="off"
                value={token}
                maxLength={256}
                placeholder="Server access token"
                onChange={(e) => {
                  clear()
                  setToken(e.target.value)
                }}
              />
            </label>
            <small>
              Use only a server you trust. Your access token stays in this tab until you disconnect or
              reload. Never paste an OpenAI or DeepSeek key here.
            </small>
          </>
        )}
        {(local || hosted) && (!choices.length || (hosted && !active)) && (
          <button
            className="control"
            disabled={!!busy || (hosted && !active && (!url.trim() || !token.trim()))}
            onClick={() => void check('list')}
          >
            {busy === 'list' ? <LoaderCircle className="ai-spin" /> : <RefreshCw />}
            {busy === 'list' ? 'Checking server…' : 'Find providers'}
          </button>
        )}
        {!hosted && !choices.length && !busy && (
          <small>
            {local
              ? 'Launch Start-with-OpenAI.cmd or Start-with-Ollama.cmd.'
              : 'Open the project with Start-with-OpenAI.cmd or Start-with-Ollama.cmd on Windows, or use the HTTPS app for hosted AI.'}{' '}
            See AI.md for DeepSeek and other providers.
          </small>
        )}
        {!!choices.length && (
          <>
            <label>
              Provider and model
              <select
                value={id}
                disabled={!!busy}
                onChange={(e) => {
                  pick(e.target.value as Provider)
                  tell('')
                }}
              >
                {choices.map((p) => (
                  <option key={p.id} value={p.id}>
                    {providerNames[p.id]} · {p.model}
                  </option>
                ))}
              </select>
            </label>
            <button className="primary" disabled={!!busy || !choice} onClick={() => void check('test')}>
              {busy === 'test' ? <LoaderCircle className="ai-spin" /> : <ShieldCheck />}
              {busy === 'test' ? 'Testing connection…' : 'Test & use model'}
            </button>
            <small>
              The test sends a short sample without board data. Your provider may charge for it.
            </small>
          </>
        )}
        {message && (
          <small className={failure ? 'ai-error' : 'ai-feedback'} role={failure ? 'alert' : 'status'}>
            {message}
          </small>
        )}
      </div>
    </section>
  )
}
