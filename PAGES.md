# BlankSpace 3.7 on GitHub Pages

The `blankspace-v2.3` branch includes the static site in `docs/`. The build bundles Inter, the example boards and media, the PDF reader and the local planner. Publish the entire generated folder so the browser can load the reader when a PDF opens. The Node service, launchers and editable project sources stay outside the site.

Each visitor works in their own browser storage. The library groups older boards into projects when opened at the same origin. Back up important projects before switching sites or browsers. A public URL shares the application and its bundled examples, including Story Edit 02. To exchange a board, export a BlankSpace project and send it through a channel appropriate for its contents. The backup includes attached files. Local conversations are excluded. Replies copied to notes or saved workflow prompts travel with the project.

## Publish the prepared build

1. Back up boards using **Export → BlankSpace project** in the browser where you made them. Record the current publishing source so you can switch back.
2. In [BlankSpace Pages settings](https://github.com/XsleuthX/BlankSpace/settings/pages), select **Deploy from a branch**.
3. Choose **blankspace-v2.3** and **/docs**. Save when you are ready to replace the current public site.
4. Wait for the Pages deployment to succeed. Open the link GitHub displays and reload the page. With the default project address it will be [xsleuthx.github.io/BlankSpace/](https://xsleuthx.github.io/BlankSpace/).
5. Open **+ → Newsroom demo**. Play the three-second clip, open the **Field log** PDF, zoom and scroll inside the card, and create a quote from a selected line. Reload and check the quote and its page reference. The [17-card field test](USABILITY.md) covers the full board.
6. Open **+ → Timeline demo**. Drag **Interview** and check that its timecode stays fixed. Collapse and reopen **Opening sequence**, then reload to check the marker position.

Keep the publishing source set to `/docs`. The repository root contains the Vite development entry. The [GitHub guide to publishing from a branch](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) explains branch selection and visibility.

## Update the build after changing the source

Run these commands from the checkout with Node.js 22.18 or newer.

```sh
npm ci
npm test
npm run build:pages
npm run preview:pages
```

The Pages build replaces the generated `docs/` folder. The verification script checks the output file list, asset references, dependency notices and common credential mistakes. Repeat the demo checks using the preview URL printed in your terminal before committing. Keep other documents outside that folder. Commit source changes and the entire regenerated `docs/` together, including removed files. GitHub Pages publishes updates from the configured branch. Run `npm run check:pages` to check the existing output and `npm run build` to regenerate the single-file desktop version.

## Connect AI on a published site

The browser handles capture, media, PDF reading, file exchange and basic workflows without a model. The assistant and model-based planning require a connection. Keep credentials out of the repository, `docs/` and all build-time variables. Use only fictional data in public examples.

Use **Research → Tools** for web search, snapshots and boards. Direct connections use OpenAI Responses or the selected provider’s Messages endpoint. For DeepSeek snapshots use Flash. If browser access is blocked, use the local launcher or a managed service running BlankSpace 3.7 to handle POST `/api/research`. Upgrade both service files together. A working chat test alone does not exercise web search, image input or the new route.

### Managed connection for a team

1. Deploy `server.mjs` and `src/personal.mjs` from the same release to a separate Node host. Preserve the `src/` subfolder. Start the service with `node server.mjs` behind HTTPS. The [AI setup guide](AI.md) covers the proxy, runtime, credentials and access checks.
2. Configure one or more provider keys in the service’s secret manager. Use `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` or `DEEPSEEK_API_KEY`. Set `BLANKSPACE_ALLOWED_ORIGIN` to the published origin, for example `https://xsleuthx.github.io`, and set a separate `BLANKSPACE_ACCESS_TOKEN`. With a custom domain, use its origin. All repositories served from a single hostname share its browser origin.
3. In the published app open **Settings → BlankSpace server**. Enter the service URL and separate access token. Choose **Find providers**, select a model, then **Test & use model**. The test uses a short synthetic prompt and may incur charges. A reload forgets the connection.
4. Limit the shared token to a trusted pilot. Anyone with the token can incur costs. For a wider deployment require individual authentication, revocation and usage limits at your gateway.

### Personal connection

**Settings → Use my API key** sends requests from the HTTPS tab directly to the chosen provider. Only use a trusted copy and browser. Page code or extensions could access a key held in tab memory. Browser, provider or site policies may block direct requests. The hosted BlankSpace service rejects personal keys.

If direct access fails, run **Start-BlankSpace.cmd** locally to use the launcher with a personal key, or configure the managed connection above. Project backups can transfer page content between these origins. Conversation history remains in its original browser and site. Review [AI setup and privacy](AI.md) before sending source material. Live provider connections were not tested in this release.
