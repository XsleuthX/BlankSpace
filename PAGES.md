# BlankSpace 2.1 on GitHub Pages

This branch includes a prebuilt site in `docs/`. The source files, Node server, example project files and Windows launchers stay outside that directory. The four demo frames and the Inter font are bundled. No external CDN or API account is required for the local planner.

## Publish the prepared build

1. Back up boards using **Export → BlankSpace project** in the browser where you made them. Record the current publishing source so you can switch back.
2. In [BlankSpace Pages settings](https://github.com/XsleuthX/BlankSpace/settings/pages), select **Deploy from a branch**.
3. Choose **blankspace-v2.1** and **/docs**. Save when you are ready to replace the current public site.
4. Wait for the Pages deployment to succeed. Open the link GitHub displays and reload the page. With the default project address it will be [xsleuthx.github.io/BlankSpace/](https://xsleuthx.github.io/BlankSpace/).
5. Open **+ → Timeline demo**. Check both images, change the interview marker, collapse and reopen the group, reload and verify the change. Export a BlankSpace project for transfer to a different origin.

Do not choose the repository root. Its `index.html` is the Vite development entry. The published site must contain only the compiled files in `docs/`. The [GitHub guide to publishing from a branch](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) explains branch selection and visibility.

## Update the build after changing the source

Run these commands from the checkout with Node.js 22.18 or newer.

```sh
npm ci
npm test
npm run build:pages
npm run preview:pages
```

The Pages build replaces the generated `docs/` folder and verifies all static files, relative asset references, dependency notices and common credential mistakes. Keep other documents outside that folder. Commit source changes and the entire regenerated `docs/` together, including removed files. GitHub Pages publishes updates from the configured branch. Run `npm run check:pages` to check the existing output and `npm run build` to regenerate the single-file desktop version.

## Enable OpenAI on a published site

The model integration needs a separate Node service. The frontend has no API key field. [AI.md](AI.md) covers the service, provider configuration, connection test and user access.

- Set `OPENAI_API_KEY` only on the Node service. Configure `BLANKSPACE_ALLOWED_ORIGIN` to match the deployed origin exactly, such as `https://xsleuthx.github.io`, and create a separate `BLANKSPACE_ACCESS_TOKEN`. For a custom domain use its origin instead.
- On the HTTPS frontend open **Settings → Workflow planner**. Enter the service URL and BlankSpace access token, choose **Find providers**, then **OpenAI → Test & use model**. A successful test uses a small API request. The connection is forgotten when the page reloads.
- Publishing this folder alone does not start a server. A private local session with **Start-with-OpenAI.cmd** can use OpenAI without any public service. Use project backups to move work between that session and Pages.
- Anyone with the hosted token can incur charges. Limit this deployment to a trusted pilot. For a larger team, require individual authentication with usage limits. Other repositories served under the same hostname share the browser origin. Use a dedicated hostname for sensitive work.
- Keep provider keys and access tokens out of Git, the Pages build and any build-time frontend variables. Use only fictional data in public demos. User-created boards stay in browser storage. Opening the public link does not share a board.

