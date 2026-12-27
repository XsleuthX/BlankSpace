# Optional local AI planning

BlankSpace works without a model. To ask a model to suggest a workflow, start the included server and open [BlankSpace on this computer](http://127.0.0.1:4177/). The local server reads its configuration when it starts. It serves one built page and the planning API. It does not sync boards across browsers.

## Start the app

Use Node.js 22.18 or newer. Open PowerShell in the folder containing `package.json`. If `dist/index.html` is already present, skip this build step.

```powershell
npm ci
npm run build
```

Choose one of the following options. Stop the server with Ctrl+C. Restart after changing settings. Set `$env:PORT = '4178'` before launch to change the port. Changing the host or port gives the browser a different local storage area, so export a backup first if you need to move a board.

### DeepSeek

With the default configuration, the server calls the [DeepSeek chat endpoint](https://api-docs.deepseek.com/) using `deepseek-flash`. Use the prompt below to keep the key out of your shell history.

```powershell
Remove-Item Env:BLANKSPACE_BASE_URL, Env:BLANKSPACE_MODEL -ErrorAction SilentlyContinue
$secret = Read-Host 'DeepSeek API key' -AsSecureString
$env:BLANKSPACE_API_KEY = [System.Net.NetworkCredential]::new('', $secret).Password
try { npm start } finally {
    Remove-Item Env:BLANKSPACE_API_KEY -ErrorAction SilentlyContinue
    $secret.Dispose()
}
```

### Local Ollama

Start Ollama and use `ollama list` to find a model installed on your computer. Replace the example name with an installed local model. This uses Ollama's [OpenAI-compatible interface](https://docs.ollama.com/api/openai-compatibility).

```powershell
Remove-Item Env:BLANKSPACE_API_KEY -ErrorAction SilentlyContinue
$env:BLANKSPACE_BASE_URL = 'http://127.0.0.1:11434/v1'
$env:BLANKSPACE_MODEL = 'qwen3.5:9b'
npm start
```

### Other compatible providers

Set `BLANKSPACE_BASE_URL` to the provider's HTTPS API base, including any version path such as `/v1`. Set `BLANKSPACE_MODEL` to a chat model and `BLANKSPACE_API_KEY` to its key using the secure prompt above. The server appends `/chat/completions` if needed. Only loopback endpoints accept plain HTTP or no key. Keep credentials out of project files, browser settings and source control.

## Review a plan

Open [model status](http://127.0.0.1:4177/api/status) to check the configuration. An enabled status means the configuration was accepted. It does not test authentication or call the provider.

For a first test, select a few interview cards and ask “Summarise these interviews into three themes and list unresolved questions in a mind map.” Review the proposed notes, source links and outputs before applying them.

- The server sends the prompt and supplied card IDs, kinds, titles and body text to the configured provider. Text may contain confidential information. Use approved material and check the selected cards before requesting a model plan. Remote providers may charge for requests.
- The browser sends up to 100 cards and limits the combined selection to 77,000 JSON characters. It sends up to 500 title characters and 5,000 body characters per card. The server limits prompts to 4,000 characters. Attached media and project settings are excluded.
- The model cannot browse the web or run commands. It can propose filters, views, notes and handoffs. Draft requests are detected from the prompt, with support for English and Chinese. A view or export request alone should leave notes empty.
- Each factual note needs an existing source ID. Notes without a source must be questions. These checks validate links and structure. Verify that the cited material actually supports each claim before publication.
- If the model returns an invalid plan, try a shorter selection or ask for fewer notes. A model request times out after 90 seconds. The server does not retry automatically.
