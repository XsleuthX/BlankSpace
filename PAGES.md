# BlankSpace 2.1.2 on GitHub Pages

The `blankspace-v2.1.2` branch includes the static site in `docs/`. The build bundles Inter, the example boards and media, the PDF reader and the local planner. Publish the entire generated folder so the browser can load the reader when a PDF opens. The Node service, launchers and editable project sources stay outside the site.

Each visitor works in their own browser storage. A public URL shares the application and its fictional demos. To exchange a board, export a BlankSpace project and send it through a channel appropriate for its contents. The backup includes attached files.

## Publish the prepared build

1. Back up boards using **Export → BlankSpace project** in the browser where you made them. Record the current publishing source so you can switch back.
2. In [BlankSpace Pages settings](https://github.com/XsleuthX/BlankSpace/settings/pages), select **Deploy from a branch**.
3. Choose **blankspace-v2.1.2** and **/docs**. Save when you are ready to replace the current public site.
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

## Enable OpenAI on a published site

Capture, media playback, PDF reading, timelines and file exchange work without a model. To enable model planning on Pages, connect a separate Node service. [AI.md](AI.md) covers the service, provider configuration, connection test and user access.

- Set `OPENAI_API_KEY` only on the Node service. Configure `BLANKSPACE_ALLOWED_ORIGIN` to match the deployed origin exactly, such as `https://xsleuthx.github.io`, and create a separate `BLANKSPACE_ACCESS_TOKEN`. For a custom domain use its origin instead.
- On the HTTPS frontend open **Settings → Workflow planner**. Enter the service URL and BlankSpace access token, choose **Find providers**, then **OpenAI → Test & use model**. The connection test sends a short sample and can incur charges. The connection is forgotten when the page reloads.
- For a private local session, **Start-with-OpenAI.cmd** runs the planner on your computer. Use project backups to move work between that session and Pages.
- Anyone with the hosted token can incur charges. Limit this deployment to a trusted pilot. For a larger team, require individual authentication with usage limits. Other repositories served under the same hostname share the browser origin. Use a dedicated hostname for sensitive work.
- Keep provider keys and access tokens out of Git, the Pages build and any build-time frontend variables. Use only fictional data in public demos. Review any extra assets before committing them.

