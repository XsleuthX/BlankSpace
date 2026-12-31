# BlankSpace 2.3 AI setup

The **AI assistant** helps you question sources, compare accounts and revise outlines across pages. The **workflow planner** proposes steps such as filtering quotes, arranging a mind map and preparing a First Cut export. You review any proposed changes.

**Local rules** handle basic workflows without a key. Chat and model-assisted planning require a connection. Access depends on your provider account, the model you select and network permissions. Tests and requests may incur API charges.

## Choose how to connect

Open **Settings → AI assistant & workflow planner**.

| Setup | Best for | Where the provider key goes |
| --- | --- | --- |
| **BlankSpace server** on this computer | Personal use with the key outside the browser | The local Node process reads an environment variable and calls the provider. |
| **Use my API key** with the local launcher | Switching between OpenAI, Claude and DeepSeek | The tab holds the key in memory. The local launcher forwards each model request to the chosen provider. |
| **BlankSpace server** on HTTPS | A managed deployment for trusted colleagues | The service holds provider keys. The browser uses a separate BlankSpace access token. |
| **Use my API key** in standalone HTML or on HTTPS | A direct connection from a trusted copy of the app | The tab sends the key to the selected provider’s fixed API address. Browser or provider restrictions may prevent access. |

**Disconnect** or reload to forget the active connection in the tab. The server can still use its configured environment keys until you remove them and restart. Disconnecting leaves previously saved project conversations on this device.

## Quick start with a personal key

1. On Windows, install Node.js 22.18 or newer, extract the release ZIP and run **Start-BlankSpace.cmd**. Keep the terminal open. Use [the local application](http://127.0.0.1:4177/). On other systems, follow [Run a local server](#run-a-local-server).
2. Select **Use my API key**. Choose **OpenAI (ChatGPT)**, **Anthropic (Claude)** or **DeepSeek**. Enter your API key in the password field and check **Model**. Replace the suggested model ID if your account uses another one.
3. Select **Connect** to keep the connection in this tab without making a model call. The launcher checks its local connection capability first. **Key untested** means BlankSpace has yet to verify model access. **Test & connect** or **Test connection** sends a short message asking for “OK” with no project text or conversation history.
4. Return to the project and ask a question. Before sending, review the sources and conversation history that the selected provider will receive.

Use an API key only in the dedicated **API key** field. Keep secrets out of cards, chat messages, workflow prompts and project files. For a managed computer, the **BlankSpace server** setup can keep the provider key outside the browser.

### Standalone HTML and HTTPS

When you open `dist/index.html` directly or visit an HTTPS site, **Use my API key** connects directly to the provider. The configurable hosted BlankSpace service never receives a personal key from that option. BlankSpace stores no provider key in a board, template, export or browser storage.

Only use this mode in a browser and a copy of BlankSpace you trust. Extensions or scripts running in the page may read a key held in memory. A shared or modified website can expose it. The browser’s cross-origin rules (CORS), the provider or the host’s content policy may block direct requests. If a test fails, open the local launcher or use a trusted managed server. Keep browser protections enabled. A locally launched session still contacts the selected cloud model when you use a cloud provider.

## Try an editorial conversation

1. Choose **+ → Newsroom demo** to open the fictional [field test](USABILITY.md). In **Field log**, highlight a relevant passage and choose **Create quote**. Select the quote, **Shop owner** and **The late rush** together.
2. Open the assistant at the bottom and choose **Research → Tools → Selected**. Ask “What do these sources establish about late-night traffic? Separate observations from claims and cite each source.” Press Enter or choose **Review message**. Expand **Card text** and, when present, **Conversation history**. Choose **Back** to revise or **Send to** for the named provider.
3. With **Memory** on, follow up with “Which question would you ask the shop owner next? Give me the question in Chinese and English.” Expand **Sources** to see which references the reply cites. Investigate any **Unmatched reference** and verify the reply against the original recordings and documents.
4. Choose **Add note** to keep a reply as an editable card. **Use in workflow** brings the question and reply to the planner for review. With memory on, the editable draft also includes up to three preceding questions. Longer material is shortened to fit the 4,000-character prompt. Check the workflow prompt, current page and selected cards before requesting a plan. Run or approve the proposed steps separately.

### Choose the source material

| Scope | What can be included |
| --- | --- |
| Selected | The selected cards on the current page. Select specific group members if you want to include their text. |
| This page | Cards across the active page, including cards hidden by view filters. |
| Whole project | All pages in the current project, starting with the active page. Other projects and templates stay outside this scope. |
| No cards | No new card text. Remove visual selections and turn **Memory** off if the request should contain only your new message. |

The assistant initially uses **Selected** when cards are selected, otherwise **This page**. The preview can include titles, excerpts, translations, speaker names, timecodes, timeline events, connection labels, credit and rights information, page names and source links. By default, the assistant uses text. For spoken material, add transcript excerpts with timecodes. Opening a remote file separately can contact its host.

### Choose a research model

Choose a provider and a model under **Workspace settings**. Switching models within a provider can reuse the connected key in memory. Enter a separate key when switching providers. With a personal OpenAI key, the **Research → Tools → Research model** menu applies to research and follow-ups, including any extra format searches you enable. The Settings option follows your configured model. Managed servers retain their own configuration. No key is copied into a page.

Sol and Astra use medium reasoning effort and a 14,000-token output ceiling. Check [API pricing](https://openai.com/api/pricing/) before sending. An interrupted or unsuccessful request may incur charges. One model handles each reviewed request. The optional searches for missing formats use the same model. Model comparisons are limited to automated tests.

### Multi-stage public research

The opt-in **Research agent** works on public briefs. It rejects attached context, past messages and images. Any details typed into the question or the editable brief go to the provider and may inform search queries. Use the regular research mode for working with private attachments.

1. Gather evidence from web citations. Run a separate search to check findings and look for corrections.
2. Search for each selected media format with fewer than two recognised sources. The log records misses and skips. Each media search uses the brief alone.
3. Write the initial draft with web tools off, using numbered references to the collected material. Reject unknown reference numbers. Identify gaps in source coverage and check scene times, narration and picture cues locally.
4. Revise the draft in a separate editorial pass. A final web pass checks the resulting script and graphic copy. The app sends public draft lines with annotated source URLs. It checks citation overlap by document and flags discrepancies, conflicts and missing assessments. The model supplies paraphrases, not authenticated extracts. Inspect the linked passages yourself.
5. Open **Research log** and **Evidence review** in the preview. Inspect the actual sources and discrepancies. Add the proposed pages or return to chat. The log counts requests and elapsed seconds per stage, not web tool calls or billed cost.

The initial budget is 11 requests plus one per selected format. Each batch of up to 48 lines keeps the original claim IDs. Targeted edits require a second web check. A recording hold replaces an unresolved contradiction. Unsupported graphics become production cues. Inspect the earlier claim and its assessment under Claims. Longer runs ask before each extra four requests. A check by the same model can share the original draft’s errors. No item is automatically marked verified.

### Web search, visual evidence and new pages

For DeepSeek board building, the review shows the maximum request count. One automatic retry can recover a skipped, empty or uncited initial web search. Quota errors, failed authentication and cancellation do not trigger a retry. The research agent counts retries within its budget. The local launcher limits simultaneous DeepSeek research calls to two.

**Interactive canvas** adds one text request to the selected DeepSeek model with the assignment, brief, draft and cited titles. The second request contains no snapshot files or unrelated chat history. The model proposes fields in JSON. BlankSpace derives positioning, IDs, relations and trusted source links locally. Empty asset slots are prompts for further sourcing. A missing or unusable plan leaves the research available. Follow-ups can propose a fresh layout using the revised research. Manual page edits stay on the earlier board.

1. Open **Research → Tools**. OpenAI uses Responses. Claude and DeepSeek use their own Messages endpoints and hosted search tools. Select DeepSeek Flash for snapshots. V4 Pro supports text and search only. Custom models and access to search depend on your provider account. The chat test does not check tool permissions.
2. Switch on **Web** to request a public search. Search queries may disclose information from the request to external search providers. Review the prompt, source scope and earlier conversation. Keep sensitive material out. Search and image inputs can incur additional charges.
3. Use **Attach visuals → Add snapshot** to choose up to three images, PDF pages or video frames on this page. Select a page or a time in seconds. Use a local attachment if a remote link is absent from the list. The review shows the exact JPEG previews. These are separate from the card text selection. No whole recording, audio track or original PDF is uploaded by this feature.
4. Choose **Build board** and ask “How have Singapore’s late-night transport options changed since 2020? Separate official timetables, operator claims and unanswered questions. Include dates and primary sources.” Edit the brief on the review screen, then confirm the research request. Inspect the proposed pages, citation links and notes with missing evidence. Choose **Add pages** to save or **Back** to keep only the reply in chat. **Preview board** on an existing result runs locally without an extra API call.

The optional second search uses the brief and, if no card text, history or visuals went into the first request, the first draft. It asks for newer primary sources and counterevidence. The app preserves the draft and appends cited checks separately. This does not establish that the claims are true. Each missing format requested can also trigger one search with the brief alone. With all options enabled, allow up to five paid requests. Any private details typed in the question or brief are part of those searches.

5. Review each link. **[S1]** refers to a card excerpt in that request, **[V1]** to a snapshot and **[W1]** to an annotated web source. OpenAI requires a completed search and URL annotations. Claude and DeepSeek citations must match returned search results. DeepSeek can also cite a matching result with a Markdown link. Citations identify sources and do not guarantee that the source supports the claim. Cards and links are laid out locally. No external app jobs are started.

The request sets `store: false` on the OpenAI Responses endpoint. Review your provider’s data policies before sending confidential work. BlankSpace retains source labels, response text and links in local conversation history. Snapshot bytes are excluded. Pages made from replies contain the saved research and source links and can be exported.

### Memory, privacy and limits

- Up to 40 recent question-and-answer exchanges are saved per project in this browser. The conversation stays with the local project across page changes. Project backups and template copies exclude the conversation. Replies copied into cards or saved workflows become ordinary project content and can travel in a backup or template. **Session only** means chat history can disappear when you leave.
- Use **Clear chat → Erase** to remove this project’s local conversation. This leaves saved notes and workflows intact. Clearing local chat cannot remove information already sent to a provider.
- **Memory** is on by default. It controls whether up to eight recent exchanges (16 messages, 24,000 characters in total) accompany the next message. Turning it off stops sending the history. It does not delete saved messages. A past reply may mention material outside your new selection. Check the review before switching providers or asking about a narrower set of cards.
- A chat message can contain up to 4,000 characters, its source context up to 60,000 characters and the reply up to 24,000 characters. Large projects can omit or shorten sources. Check the preview and narrow the scope to preserve a crucial passage.
- A model request sends the reviewed material to the selected provider. Check your organisation’s policies and the provider’s retention terms first. Keep confidential sources out of any service that lacks approval. The app uses `store: false` for OpenAI. This setting alone does not establish the provider’s retention policy.

## Plan a workflow

Open **Workflow** in the assistant. With local rules, try “Show only quotes in a table, export to First Cut”. For an AI synthesis, select the relevant cards and ask “Summarise these interviews into three themes and list unresolved questions.” Inspect **Review prompt and text**, then choose **Request plan**. Review **Proposed notes**, their source references and the export targets.

Workflow planning has a separate context. A new plan uses the prompt and the selected cards on the current page. With no selection, it starts with an empty card list. **All cards** includes that page. For an import workflow, the model step uses the imported cards that match the workflow filters. Each plan can include up to 100 cards and up to 77,000 characters of serialised context. Titles are shortened to 500 characters and card text to 5,000 per card. The prompt limit is 4,000 characters.

## Run a local server

The release ZIP includes the single-file application. For a source checkout that lacks `dist/index.html`, build from the folder containing `package.json` before setting server credentials.

```sh
npm ci
npm run build
```

Run `npm start` with Node.js 22.18 or newer. Open [127.0.0.1 on port 4177](http://127.0.0.1:4177/) or the printed local address if you set `PORT`. Leave both hosted access variables unset for a local session. Use Ctrl+C in the terminal to stop the service.

To keep provider keys on the server, configure the variables below before starting it. Choose **BlankSpace server** in Settings. Use **Find providers** if necessary. Select **Provider and model → Test & use model**. This test sends a synthetic planning prompt with an empty card list and validates the resulting workflow. Listing providers makes no model call.

| Provider | Server setting | Default model or route |
| --- | --- | --- |
| OpenAI | `OPENAI_API_KEY` | `gpt-5.4-mini` |
| Anthropic (Claude) | `ANTHROPIC_API_KEY` and optionally `ANTHROPIC_MODEL` | `claude-sonnet-4-6` |
| DeepSeek | `DEEPSEEK_API_KEY` | `deepseek-flash` |
| Ollama | `BLANKSPACE_OLLAMA_MODEL` | An installed model from `ollama list`, via `http://127.0.0.1:11434/v1` |
| Compatible Chat Completions service | `BLANKSPACE_BASE_URL`, `BLANKSPACE_MODEL` and `BLANKSPACE_API_KEY` | Supply the HTTPS API base including its version path. The service appends `/chat/completions` as needed. Only loopback endpoints allow HTTP or keyless use. |

You can enable multiple providers. Keep their keys separate and restart the server after changes. The legacy `BLANKSPACE_API_KEY` setting still selects DeepSeek by default. Explicit compatible provider settings take precedence for the same provider.

**Windows shortcuts.** Run **Start-with-OpenAI.cmd** to enter your [OpenAI API key](https://platform.openai.com/api-keys) at a hidden PowerShell prompt. It sets a temporary process variable if `OPENAI_API_KEY` is absent. Choose **BlankSpace server → OpenAI → Test & use model** in Settings. For an installed Ollama model, start Ollama and run **Start-with-Ollama.cmd**. Select the installed model name when prompted. Model support for structured workflow output can vary.

## Connect an HTTPS site such as GitHub Pages

For a shared [Pages deployment](PAGES.md), deploy **`server.mjs` and `src/personal.mjs` from the same release** as a separate Node service. Preserve the relative `src/` path. These two files run without npm runtime dependencies. In hosted mode the Node service exposes the API only, and the static host serves the app.

1. Configure the service with Node.js 22.18 or newer and the start command `node server.mjs`. Use your host’s assigned `PORT`. Keep the raw Node port private. The trusted HTTPS proxy must overwrite `X-Forwarded-Proto` with `https`, preserve `Origin` and `Authorization`, allow OPTIONS requests and permit responses of at least 90 seconds.
2. Put the provider keys in the service’s secret manager. Keep them out of Git, build variables, URLs and logs. Set both access variables below. An incomplete or malformed pair stops startup.
3. Open the HTTPS frontend. Under **Settings → BlankSpace server**, enter the service address such as `https://planner.example.org` and its separate **BlankSpace access token**. If using a path prefix, configure the proxy to strip that prefix. BlankSpace appends the API paths.
4. Choose **Find providers**, select the provider and click **Test & use model**. Replace the service token and restart to revoke access. Disconnecting a tab only forgets that tab’s credentials.

| Variable | Required value |
| --- | --- |
| `BLANKSPACE_ALLOWED_ORIGIN` | One exact HTTPS origin, for example `https://xsleuthx.github.io`. Omit the repository path and trailing slash. All repositories on that hostname share the browser origin. Use a dedicated hostname for sensitive projects. |
| `BLANKSPACE_ACCESS_TOKEN` | A separate random bearer token, 32–256 URL-safe characters. Generate a fresh token locally with the command below and keep it private. Never enter a provider key in this field. |

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The service validates the allowed origin and bearer token on every hosted data request. Preflight checks the exact origin, route, method and allowed headers. The shared token grants access to every configured model. Set provider spending limits and restrict the token to a trusted pilot. For a larger team add individual authentication, revocation and user quotas at an identity-aware gateway.

## API checks and troubleshooting

| Route | Behaviour |
| --- | --- |
| GET `/api/status` | Lists available providers and models. Only direct loopback connections advertise `personal: true`. |
| POST `/api/test` | Sends a synthetic planning sample and validates the response. |
| POST `/api/chat` | Accepts `provider`, `prompt`, `history` and `context`. Returns `answer`. The personal connection test uses this route with no project context or prior messages when launched locally. |
| POST `/api/research` | OpenAI, Anthropic and DeepSeek. Accepts the chat fields and a `research` object with `web`, `board` and `visuals`. Maximum 3 MiB per request. Returns `answer` and `links`. |
| POST `/api/plan` | Accepts a prompt and card text. Returns a validated workflow proposal. |

Only the direct local launcher accepts an optional `personal` object containing `key` and `model` on POST requests. It requires a matching browser origin. Hosted mode rejects personal credentials. The app’s personal-key routes use fixed provider URLs and reject redirects.

The Node service limits concurrent requests to two per process, with a shared limit of 30 hosted requests per minute. The timeout is 240 seconds for Sol and Astra research and 90 seconds for other requests. Check the account, model ID, quota, context size and service variables when a request fails. A successful chat test does not guarantee structured planning support. The automated tests use simulated provider responses. Live API access and provider billing were not tested for this release.
