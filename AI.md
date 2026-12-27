# BlankSpace 2.1.1 AI setup

**Local rules** run in the browser without an account. To plan with a model, connect the optional Node server. Opening the HTML file directly supports local rules. The Windows launchers open the app at [127.0.0.1 on port 4177](http://127.0.0.1:4177/). An HTTPS site such as GitHub Pages can use a separately hosted server.

The app returns to **Local rules** after reload. A model connection lasts for the current tab. Boards remain in browser storage. Export a project backup before changing the browser, origin or port.

## Try the newsroom workflow

1. Choose **+ → Newsroom demo**. The [17-card field test](USABILITY.md) uses the fictional sources on this board. Quick capture, grouping, playback and PDF reading all work with **Local rules**.
2. Select a line in **Field log** and choose **Create quote**. Check the text and its page reference. Shift-click to select the new quote, **Shop owner** and **The late rush**. For a whole group, use **Ask about group** in the group inspector and check the selection.
3. Once a model is connected, try “Summarise what the selected sources establish about the late rush. List the questions we still need to verify.” Open **Review prompt and text**. Check which cards are included, then choose **Request plan** if the material is approved for that provider.
4. Open **Proposed notes** and check each claim against the named sources. The model receives card text. To use a recording, add a transcript or an excerpt from Transcriber. To use a PDF, select the passages you need.

## Windows with OpenAI

1. Install Node.js 22.18 or newer. Extract the whole project folder. Double-click **Start-with-OpenAI.cmd**.
2. Enter your [OpenAI API key](https://platform.openai.com/api-keys) at the hidden PowerShell prompt. The launcher skips this prompt when `OPENAI_API_KEY` is already set. The prompt sets a temporary process variable. No key is written to the application or project files.
3. Keep the terminal open. In **Settings → Workflow planner**, choose **OpenAI · gpt-5.4-mini** and select **Test & use model**.
4. Select a few cards. Try “Summarise these interviews into three themes and list unresolved questions.” Check the selected text before submitting, then review the proposed source links and outputs.
5. Choose **Local rules** to disconnect. Press Ctrl+C in the terminal to stop the server.

The test uses `/api/test` to send a short, fixed prompt with an empty card list through the selected model. It may incur API charges. Finding configured providers makes no model request. The OpenAI integration uses [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini) with Chat Completions, [strict JSON Schema](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=chat) and `store: false`. Review your organisation's provider agreements before submitting sensitive material.

## Other platforms and providers

Run commands from the folder containing `package.json`. If `dist/index.html` is missing, build once before setting credentials.

```sh
npm ci
npm run build
```

Set provider variables in the server environment and run `npm start`. Restart after changing settings. To choose another port, set `PORT` before running `npm start`. For local use leave both hosted access variables unset.

| Provider | Server environment |
| --- | --- |
| OpenAI | `OPENAI_API_KEY` connects only to the fixed OpenAI endpoint. |
| DeepSeek | `DEEPSEEK_API_KEY` enables `deepseek-flash`. Existing `BLANKSPACE_API_KEY` configurations continue to use [DeepSeek](https://api-docs.deepseek.com/) by default. |
| Ollama | Use **Start-with-Ollama.cmd** on Windows, or set `BLANKSPACE_OLLAMA_MODEL` to a model from `ollama list`. The local [Ollama endpoint](https://docs.ollama.com/api/openai-compatibility) defaults to `http://127.0.0.1:11434/v1`. |
| Custom Chat Completions server | Set `BLANKSPACE_BASE_URL` to the HTTPS API base including the version path, `BLANKSPACE_MODEL` to its model and `BLANKSPACE_API_KEY` to its own key. The server appends `/chat/completions` where necessary. Loopback endpoints may use HTTP without a key. |

You can configure several providers together. Their names appear in the provider selector. An explicit compatible endpoint has priority over a dedicated variable for the same provider. Do not reuse the OpenAI key for a different provider.

## Connect an HTTPS site such as GitHub Pages

This is optional. The static site contains no provider keys. The server defaults to loopback mode and rejects requests from other origins. For the `blankspace-v2.1.1` [Pages build](PAGES.md), deploy **server.mjs** as a separate Node service behind a managed HTTPS endpoint. It has no npm runtime dependencies.

1. Run `node server.mjs` with Node.js 22.18 or newer. Use your host's assigned `PORT`. Keep the raw Node port private. The trusted HTTPS proxy must overwrite `X-Forwarded-Proto` with `https`, preserve `Origin` and `Authorization`, allow OPTIONS requests and permit response times of at least 90 seconds.
2. Add provider credentials in the service's secret manager. Keep credentials out of Git, the static build, browser fields, URLs and logs.
3. Set **both** access variables below. Providing just one or a malformed value stops startup. Hosted mode listens on the assigned port and exposes only the API. The static host serves the HTML page.
4. On the HTTPS frontend, open **Settings → Workflow planner**. Enter the **server address** such as `https://planner.example.org` and the separate **BlankSpace access token**. If using a proxy prefix, enter the base including that prefix and configure the proxy to strip it. The app appends the API paths.
5. Choose **Find providers**, pick a model and click **Test & use model**. Choose **Local rules** or reload the tab to forget the connection. To revoke a token server-side, replace it in the host's secret manager and restart.

| Variable | Value |
| --- | --- |
| `BLANKSPACE_ALLOWED_ORIGIN` | One exact HTTPS origin, for example `https://xsleuthx.github.io`. Omit the repository path and trailing slash. Wildcards are rejected. All repositories on that hostname share the origin. Use a dedicated domain if they have different trust levels. |
| `BLANKSPACE_ACCESS_TOKEN` | A separate random bearer token for the BlankSpace API. Use 32–256 URL-safe characters. Generate a fresh token locally with the command below and keep it private. Provider keys are rejected. |

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The hosted API requires a matching origin and bearer on every data request. The unauthenticated browser preflight checks the exact origin, route, method and allowed headers. The frontend keeps the token in memory and omits cookies. This token grants access to every configured model and can incur charges. For an individual or small trusted pilot, rotate the token when access changes. For newsroom-wide deployment, add individual sign-in, revocation and quotas at an identity-aware gateway before inviting users. Restrict provider spending separately. The built-in limits of two simultaneous requests and 30 hosted attempts per minute are per server process.

## API and privacy checks

| Route | Behaviour |
| --- | --- |
| GET `/api/status` | Lists server-configured providers and model names without testing them. |
| POST `/api/test` | Accepts only a provider choice. Sends a synthetic sample and validates the returned plan. |
| POST `/api/plan` | Accepts a provider, prompt and text context. Returns a validated workflow proposal. |

- For a direct prompt, the browser sends the prompt and the selected cards’ IDs, types, titles and text. With no selection, the initial model request contains the prompt and an empty card list. Choose **All cards** in the prompt panel to include the whole board. For an import workflow, the model step uses the imported cards that match the workflow filters. Check **Review prompt and text** before confirming either route.
- Card text can include translations, speakers, source names, time ranges, attribution, verification notes and timeline details. Text you extract from a PDF becomes part of a quote. The browser leaves the underlying PDF, images, audio and video out of the planning request. Opening linked files can separately contact their hosts.
- The browser accepts up to 100 cards, 200 characters per card ID, 77,000 JSON characters of context and a 4,000-character prompt. It truncates each title to 500 characters and the combined text of each card to 5,000 characters.
- The planner has no web search, direct editing or publishing tools. Draft requests support English and Chinese. Notes need valid source IDs or an explicit question. Check the cited material yourself before publication. A valid reference alone cannot establish accuracy.
- The Node service times out a model request after 90 seconds. There is no automatic retry. Try fewer cards or a shorter prompt. For an unavailable provider, check its environment variables and restart the server. For hosted connection errors, check the exact frontend origin, HTTPS proxy and separate access token.
