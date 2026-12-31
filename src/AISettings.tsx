import { useEffect, useRef, useState } from 'react'
import { KeyRound, LoaderCircle, RefreshCw, Server, ShieldCheck, Sparkles, Unplug } from 'lucide-react'
import {
  connectAI,
  connectPersonal,
  currentAI,
  disconnectAI,
  listProviders,
  localServerAvailable,
  providerNames,
  testPersonal,
  type Model,
  type Provider,
} from './ai'
import { defaults, supportsVisuals, type PersonalProvider } from './personal.mjs'
import './ai-settings.css'

const names = { openai: 'OpenAI (ChatGPT)', anthropic: 'Anthropic (Claude)', deepseek: 'DeepSeek' }
const catalog: Record<PersonalProvider, Record<string, string>> = {
  openai: {
    'gpt-6.3-astra': 'GPT-6.3 Astra',
    'gpt-6.2-sol': 'GPT-6.2 Sol',
    'gpt-6.1-terra': 'GPT-6.1 Terra',
    'gpt-6-luna': 'GPT-6 Luna',
    'gpt-5.4-mini': 'GPT-5.4 mini',
  },
  anthropic: {
    'claude-opus-5-6': 'Claude Opus 5.6',
    'claude-sonnet-5-6': 'Claude Sonnet 5.6',
    'claude-haiku-5-5': 'Claude Haiku 5.5',
    'claude-fable-5-2': 'Claude Fable 5.2',
    'claude-sonnet-4-6': 'Claude Sonnet 4.6',
    'claude-opus-4-6': 'Claude Opus 4.6',
  },
  deepseek: {
    'deepseek-flash': 'DeepSeek Flash',
    'deepseek-v4-pro': 'DeepSeek V4 Pro',
  },
}
type Mode = 'personal' | 'server'
type Action = 'list' | 'test' | 'connect' | 'verify' | 'retest'

export function AISettings({ onChange }: { onChange: (label: string) => void }) {
  const local = localServerAvailable()
  const [active, select] = useState(currentAI)
  const serverActive = active && !active.personal
  const hosted = typeof location !== 'undefined' && location.protocol === 'https:'
  const direct = hosted || (typeof location !== 'undefined' && location.protocol === 'file:')
  const [mode, setMode] = useState<Mode>(serverActive ? 'server' : 'personal')
  const initial = active?.personal ? (active.id as PersonalProvider) : 'openai'
  const [provider, setProvider] = useState<PersonalProvider>(initial)
  const [model, setModel] = useState(active?.personal ? active.model : defaults[initial])
  const [custom, setCustom] = useState(!Object.hasOwn(catalog[initial], model))
  const [key, setKey] = useState('')
  const [url, setUrl] = useState(active?.base || '')
  const [token, setToken] = useState('')
  const [choices, update] = useState<Model[]>([])
  const [id, pick] = useState<Provider>(active?.id || 'openai')
  const [busy, setBusy] = useState<Action | ''>('')
  const [message, tell] = useState('')
  const [failure, setFailure] = useState(false)
  const task = useRef<AbortController | null>(null)
  const choice = choices.find((p) => p.id === id)
  const reusing = active?.personal && !key && active.id === provider && active.model === model.trim()
  const reusableKey = active?.personal && active.id === provider
  const disabled = !!busy || !model.trim() || (!key.trim() && (!reusableKey || key.length > 0))

  function clear() {
    task.current?.abort()
    update([])
    setBusy('')
    tell('')
    setFailure(false)
  }

  function disconnect() {
    clear()
    disconnectAI()
    select(undefined)
    setToken('')
    setKey('')
    onChange('')
    tell('Disconnected. Local rules are active.')
  }

  function toggle(next: Mode) {
    if (mode === next) return
    clear()
    setKey('')
    setToken('')
    setMode(next)
  }

  async function check(action: Action) {
    task.current?.abort()
    const controller = new AbortController()
    task.current = controller
    const server = hosted ? (serverActive ? null : { base: url, token }) : { base: '', token: '' }
    setBusy(action)
    setFailure(false)
    tell('')
    try {
      if (action === 'list') {
        const list = await listProviders(server, controller.signal)
        if (controller.signal.aborted) return
        update(list)
        pick(list.find((p) => p.id === id)?.id || list[0]?.id || 'openai')
        if (!list.length)
          tell('No server models configured. Choose Use my API key or configure the launcher.')
        return
      }
      if (action === 'retest') {
        await testPersonal(controller.signal)
        if (controller.signal.aborted) return
        select(currentAI())
        tell('Test passed. No project text was sent.')
        return
      }
      const label =
        action === 'test' && choice
          ? await connectAI(server, choice, controller.signal)
          : await connectPersonal(
              { id: provider, key, model },
              action === 'verify',
              controller.signal,
              !!reusableKey,
            )
      if (controller.signal.aborted) return
      select(currentAI())
      onChange(label)
      setKey('')
      setToken('')
      tell(
        action === 'connect'
          ? 'Key ready in this tab. No model request was made.'
          : 'Test passed. No project text was sent.',
      )
    } catch (error) {
      if (controller.signal.aborted) return
      setFailure(true)
      tell(error instanceof Error ? error.message : 'Unable to connect.')
    } finally {
      if (!controller.signal.aborted) setBusy('')
    }
  }

  useEffect(() => {
    if (mode === 'server' && (local || (hosted && serverActive))) void check('list')
    return () => task.current?.abort()
  }, [mode])

  return (
    <section className="ai-settings" aria-label="AI assistant and workflow planner">
      <div className="ai-row">
        <strong>
          <Sparkles size={17} /> AI assistant & workflow planner
        </strong>
        {active && (
          <button type="button" onClick={disconnect}>
            <Unplug size={16} />
            Disconnect
          </button>
        )}
      </div>
      {active ? (
        <div className="ai-enabled">
          {active.personal && !active.tested ? <KeyRound size={18} /> : <ShieldCheck size={18} />}
          <span>
            {providerNames[active.id]} · {active.model}
            <small>
              {active.personal
                ? (active.local ? 'This computer' : 'Direct provider access') +
                  ' · ' +
                  (active.tested ? 'Tested' : 'Key untested')
                : active.base || 'This computer'}
            </small>
          </span>
        </div>
      ) : (
        <small>Local rules are active for offline workflows. Connect a model for chat and research.</small>
      )}
      <div className="ai-methods" role="group" aria-label="Connection type">
        <button type="button" aria-pressed={mode === 'personal'} onClick={() => toggle('personal')}>
          <KeyRound size={16} />
          Use my API key
        </button>
        <button type="button" aria-pressed={mode === 'server'} onClick={() => toggle('server')}>
          <Server size={16} />
          BlankSpace server
        </button>
      </div>
      <div className="ai-panel">
        {mode === 'personal' ? (
          local || direct ? (
            <>
              <div className="ai-choice">
                <label>
                  Provider
                  <select
                    value={provider}
                    disabled={!!busy}
                    onChange={(e) => {
                      const next = e.currentTarget.value as PersonalProvider
                      clear()
                      setProvider(next)
                      const nextModel =
                        active?.personal && active.id === next ? active.model : defaults[next]
                      setCustom(!Object.hasOwn(catalog[next], nextModel))
                      setModel(nextModel)
                      setKey('')
                    }}
                  >
                    {Object.entries(names).map(([name, label]) => (
                      <option key={name} value={name}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Model
                  <select
                    aria-label="Model"
                    disabled={!!busy}
                    value={custom ? 'custom' : model}
                    onChange={(e) => {
                      const value = e.currentTarget.value
                      tell('')
                      setCustom(value === 'custom')
                      setModel(value === 'custom' ? '' : value)
                    }}
                  >
                    {Object.entries(catalog[provider]).map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                    <option value="custom">Custom model ID…</option>
                  </select>
                </label>
              </div>
              {custom && (
                <label>
                  Custom model ID
                  <input
                    value={model}
                    disabled={!!busy}
                    autoComplete="off"
                    autoCapitalize="off"
                    maxLength={160}
                    spellCheck={false}
                    placeholder={defaults[provider]}
                    onChange={(e) => {
                      tell('')
                      setModel(e.currentTarget.value)
                    }}
                  />
                </label>
              )}
              <div className="ai-capabilities" role="status">
                {custom
                  ? 'Search and visual support depend on the model.'
                  : supportsVisuals(provider, model)
                    ? 'Web search · Visuals · Board building'
                    : 'Web search · Board building. Choose Flash to attach visuals.'}
              </div>
              <label>
                API key
                <input
                  type="password"
                  value={key}
                  disabled={!!busy}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="off"
                  data-1p-ignore
                  data-lpignore="true"
                  maxLength={512}
                  placeholder={
                    reusableKey
                      ? 'Key in use · Enter a replacement'
                      : 'Enter your ' + providerNames[provider] + ' API key'
                  }
                  onChange={(e) => {
                    tell('')
                    setKey(e.currentTarget.value)
                  }}
                />
              </label>
              <details className="ai-help">
                <summary>Key privacy and API costs</summary>
                <small>
                  The key stays in memory until disconnect or reload.{' '}
                  {local
                    ? 'The launcher on this computer forwards requests to the selected provider.'
                    : 'This tab sends requests directly to the provider. Browser extensions can read keys and some providers block browser requests. For better key protection, use the local launcher with a server key.'}
                </small>
                <small>
                  Connecting is free. Tests and prompts may incur API charges. The optional test sends a
                  short message with no project data.
                </small>
              </details>
              <small>Keys stay in this tab. Tests and prompts may incur charges.</small>
              <div className="ai-commands">
                {reusing ? (
                  <button className="control" disabled={!!busy} onClick={() => void check('retest')}>
                    Test connection
                  </button>
                ) : (
                  <>
                    <button className="control" disabled={disabled} onClick={() => void check('verify')}>
                      Test &amp; connect
                    </button>
                    <button className="primary" disabled={disabled} onClick={() => void check('connect')}>
                      {reusableKey && !key ? 'Use model' : 'Connect'}
                    </button>
                  </>
                )}
              </div>
            </>
          ) : (
            <small>
              Use the local BlankSpace launcher, standalone HTML file or an HTTPS site to connect an API
              key.
            </small>
          )
        ) : (
          <>
            {hosted && !serverActive && (
              <>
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
                  Use only a server you trust. The token stays in this tab until you disconnect or reload.
                  Never paste a provider API key in this field.
                </small>
              </>
            )}
            {(local || hosted) && (!choices.length || (hosted && !serverActive)) && (
              <button
                className="control"
                disabled={!!busy || (hosted && !serverActive && (!url.trim() || !token.trim()))}
                onClick={() => void check('list')}
              >
                <RefreshCw />
                Find providers
              </button>
            )}
            {!hosted && !choices.length && !busy && (
              <small>
                {local
                  ? 'Start the launcher with a configured provider to use a server model.'
                  : 'Open the project with a local launcher or use the HTTPS app to connect a hosted server.'}{' '}
                See AI.md for setup.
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
                  <ShieldCheck />
                  Test &amp; use model
                </button>
                <small>
                  The test sends a short sample without project data. Your provider may charge for it.
                </small>
              </>
            )}
          </>
        )}
        {busy && (
          <div className="ai-row">
            <strong role="status">
              <LoaderCircle size={16} className="ai-spin" />
              {busy === 'list'
                ? 'Checking server…'
                : busy === 'connect'
                  ? 'Connecting…'
                  : 'Testing connection…'}
            </strong>
            <button onClick={clear}>Cancel</button>
          </div>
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
