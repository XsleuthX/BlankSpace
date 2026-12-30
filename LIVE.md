# Working together in BlankSpace 2.4

## Start with a test page

1. Open [BlankSpace](https://blankspace-studio.onrender.com/) and choose a page. For sensitive work, duplicate it and remove anything you cannot share. A filter or a collapsed group still includes the hidden cards.
2. Choose **Share**, enter a display name and choose **Start live session**. Allow time for the server to wake up. Use **Copy editor link** and send it privately. Keep the host tab open.
3. A teammate opens the link in a new tab, enters a name and chooses **Join live page**. They work in a temporary workspace. Each person controls their own view, zoom, playback and selection.
4. Try editing a quote while your teammate moves a scene. In Canvas or Mind map, peers in the same view have coloured pointers. Open **Live** and click a teammate with a selected card to locate it. Undo on the canvas reverses your edits. Text fields may also have native browser undo.
5. Wait for **Up to date** before closing. The host's page saves in that browser, including teammates' edits. Guests should use **Export → Current page only** to keep a copy. Use **Live → End for everyone → Confirm** to disconnect the room. Closing the tab alone is different from ending the session.

## What travels

- The invitation is an editor capability. Anyone who has it can read, edit, delete and export content. Names are self-declared. Only the creating tab has the session control token. Ending a session cannot retract a copy. There are no viewer roles, accounts or recovery service in this pilot.
- The room includes cards, text, metadata, references, connections, timelines, scenes, shot order and layout. An uploaded file remains on the device that attached it. Other editors may see an empty media card. Demo assets and direct URLs work if accessible on the other device. URLs can reveal signed access or request remote content. Check links and captions before inviting others.
- Other pages, library structure, local conversations, workflow execution state and provider credentials are excluded. AI replies saved as cards become shared. A participant can submit shared content to their own AI provider. Avoid restricted materials.
- Page updates use Yjs and browser AES-GCM with a fresh random key in the URL fragment. The relay receives encrypted updates over WSS. The relay can see session identifiers, names, cursor coordinates, selected card IDs, views, traffic and timing. Keep the full invitation private. The invitation is never required for AI calls.
- Same-field text edits on card titles and bodies merge. Separate metadata fields and separate timeline events merge. Competing writes to one scalar, list or event field resolve to a single value. Coordinate major reorders, simultaneous moves and deletes.

## Operations and limits

The public frontend on GitHub's `blankspace-v2.3` branch publishes the `docs` build on Render. The free Singapore service runs `node rooms.mjs` on the `blankspace-live` branch. Deploy the relay separately so shipping CSS or UI changes leaves active rooms alone. This is a single-process relay. The health endpoint is `/healthz`. Only the exact configured origin is allowed. No provider keys are required.

Rooms live in RAM. Expect at most eight participants, eight hours, 5,000 initial cards, 12,000 initial wires, a 1.9 MB initial document and 8 MiB of encrypted update history per room. When everyone leaves, a two-minute reconnect window starts. A restart or deployment immediately clears rooms. Reconnecting to a surviving room replays missed changes and sends local pending edits. If a room expires, export any unsent work and start a new session. A new invitation cannot recover a previous room. The free server can take about a minute to wake. Use a current HTTPS browser. Keep critical work backed up separately.

## Local development

Run `npm ci` and `npm test` for the local relay and two-client tests. For local UI development, run the relay with `ROOM_ORIGIN` set to the exact local app origin and point the development client at its local WebSocket endpoint. The production client uses the deployed relay. File downloads and unrelated origins are excluded from the production relay.

