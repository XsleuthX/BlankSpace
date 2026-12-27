# BlankSpace 2.1.2

BlankSpace is a local-first research canvas for video teams. Arrange interviews, questions, sources and visual references on one board. Switch between Canvas, Mind map, Table, Mood board and Workflow to work with the same cards.

**First visit?** Choose **+ → Newsroom demo** to open a separate board with all 17 card types. Try the [17-card field test](USABILITY.md) to follow a story from source material to an edit.

## Open BlankSpace

- **Windows with OpenAI** — Extract the release ZIP, install Node.js 22.18 or newer and double-click `Start-with-OpenAI.cmd`. Enter the API key at the hidden prompt. In **Settings → Workflow planner**, select **OpenAI → Test & use model**. The test makes a small billable request. [AI setup](AI.md) covers the server, other providers and privacy.
- **Local without AI** — On Windows with Node.js 22.18 or newer, run `Start-BlankSpace.cmd`. It opens [BlankSpace on this computer](http://127.0.0.1:4177/). Alternatively, open `dist/index.html` in the release ZIP after extracting it. The single-file version includes fonts, sample media and the local planner. Export a backup before closing, especially when using a file URL.
- **GitHub Pages** — The `blankspace-v2.1.2` branch includes the compiled frontend in `docs/`. See the [publishing guide](PAGES.md) for the branch settings, rebuild command and hosted API option.
- **From source** — Use `npm ci`, `npm test`, `npm run build` and `npm start`. Use `npm run dev` while editing the frontend. Start the Node server with the built app to exercise local AI.

Choose the board title to create a blank board, rename it, switch boards or browse templates. The Tokyo projects use fictional interviews and AI-generated reference images.

## Capture and arrange material

- Open **+** and type or paste into **Quick capture**. Press **Enter** to accept the suggested type, use **Shift + Enter** for another line, or pick a different card type below the text. Pasting directly onto the canvas also recognises common file URLs, web links, checkbox lists and a single timed subtitle cue.
- Try pasting `00:00:01,000 --> 00:00:04,000` followed by a line of dialogue. Choose **Quote** to keep the text and both time points. For a checklist, enter one task per line and choose **Task**.
- Double-click a card’s title to open its inspector. The **Add another** button (**+** beside **Done**) creates a blank card of the same type. **Ctrl/Cmd + Enter** finishes editing. A new shot added this way keeps the current shot’s scene.
- In **Canvas** or **Mind map**, select an unlocked card and drag its bottom-right handle. Expand collapsed groups first on Canvas. To enter an exact size, click the handle or choose **Resize** in the floating toolbar, enter **W** and **H** in pixels and press **Enter**. Mind map keeps its own sizes. With the handle focused, arrow keys adjust one pixel at a time, or ten with **Shift**.

## Choose a view for the job

Each card has one title, attachment, caption, credit and set of links. Update these wherever you are. Switching views leaves the positions on Canvas intact.

| View | A practical starting point | Controls |
| --- | --- | --- |
| Canvas | Arrange a recording, a clip and the notes from a shoot. | Move, resize, group and connect. Lock the frame to protect all members, including nested groups. |
| Mind map | Find the evidence behind a claim. Select **PDFs** and toggle **Links** to see each document with its immediate neighbours. | **Linked cards** omits isolated items when the board has relationships. **All cards** reveals everything. Dashed lines indicate implicit membership, hierarchy or source relationships. Select one card and choose **Focus connections** to trace its neighbours. |
| Table | Check footage permissions and missing credits before a cut. | Choose **Assets**, search by title or source, edit **Credit & rights** in the row and sort by usage rights. Choose **All** to include blank records, notes and transcript passages. |
| Mood board | Compare a location still, a selected shot, an interview excerpt and a page of a visual brief. | **Visuals** shows images, videos, PDFs and palettes. **Audio** includes recordings and audio excerpts. Use **Manual order** to drag the grip or focus it and press an arrow key. Use the eye icon to hide a reference and **Hidden** to restore it. |

Choose a thumbnail to zoom an image, page through a document or play a recording. Previous and next follow the visible results. **Details** edits the shared card, **Connections** opens its local map and **Canvas** locates the original. Add a file directly from Table or Mood board with **Upload**. Filters use each card’s attachment, so a Shot with an image appears in Images. A shot description with no file is available under **All** or by card type.

Table and Mood board remember separate filters, searches, sort orders, manual arrangements, hidden cards, density and pages for each board in this browser. Mind map remembers its content filter and Links setting. Pan and zoom are temporary. A BlankSpace project export includes board content, links, map node sizes and locks. It omits these personal browser preferences. To undo a view-only change, move the card back, restore it or change the filter. Undo and redo apply to board edits.

## Work with recordings and documents

Open **+ → Newsroom demo** and play **Platform · Camera 02**. Then play **Departure · 3 s**. Both cards use the same eight-second video. The clip plays from second one to second four. **Room tone · Test signal** is synthetic audio. The **Shop owner** quote is a separate fictional interview.

1. Choose **+ → Upload**, drop a file on the canvas or create a blank media card and choose its file. For hosted media use **Direct file URL**. Use **Web link** for a watch page. Playback depends on the browser’s codec support and the host’s access rules.
2. On a video or audio card, set **In** and **Out**, then choose **Clip from range** or **Quote**. To borrow a recording for an existing clip or quote, choose **Use media from board** in the inspector. Each excerpt keeps its own range. After replacing a source file, choose **Detach recording** on each existing excerpt and select the updated source again.
3. Play, pause, scrub, mute or expand the player on the card. Play again after the out point to repeat the excerpt. Expand for the browser’s full controls. Drag the title to move the card. The canvas player requests the recording when you press play.
4. Scroll inside the **Field log** PDF. Enter a page number, use **−** or **+** to zoom, or click the percentage to fit the page to the card. Select a passage and choose **Create quote**. The new card links back to the PDF and records the source page. Open the Quote and use **Find source** to jump to that page. Scanned pages need a selectable text layer for this step.

Local PDFs open in the card. Expand the reader to **Download PDF**. For an HTTPS PDF, **Load preview** requests the file from its host. If the host blocks the preview, choose **Open original** or attach a downloaded copy.

## Try the Timeline and Group demo

Open **+ → Timeline demo** to create a separate board. Drag the **Interview** marker to a new position, then click it. Edit its timecode and select **Use source start time** to restore the quote’s original start. Select the linked title to reveal the quote. Drag the **Opening sequence** header to move the two images and quote together.

### Timeline

- New timelines start in **Free placement**. Drag a dot or its label without changing the date or time. Double-click the line to place a blank marker, or choose **+ Event** to put one in a gap. Click a marker to edit its title, time, details, source URL and linked cards.
- Choose **Equal spacing** for evenly distributed markers or **Proportional** to lay them out by time. An ordinary drag switches back to free placement. To retime by dragging, choose **Proportional** and enable **Change timecodes when dragging** or **Change dates when dragging**.
- **History** accepts years, months, dates and BCE dates. **Project** uses calendar dates. **Media** accepts seconds, a clock time or a non-drop timecode such as `00:01:12:08`. Frame rates are 24, 25, 30, 50 and 60 fps. Changing the rate rounds frame-based values to the nearest new frame.
- After a Transcriber import, add a timeline. Choose **Use … timed cards** to turn up to 24 unlinked quotes and clips into events per batch. This replaces only the three untouched starter milestones. **Append** retains edits. Times are relative to each recording, so two interviews can start at zero. Each event copies the excerpt and links to the source. Select **Use source start time** to refresh a changed start.
- A classic board keeps its original timeline shape. Choose **Upgrade timeline** in the inspector to migrate markers and linked groups. Enter dates for markers that have only a position.

### Group

- Shift-click cards or Shift-drag a selection box. Choose **Group** or press **Ctrl/Cmd + G**. With nothing selected, choose **+ → Group** for an empty frame.
- Move or resize an expanded frame until it touches free cards. Release to capture the highlighted cards. Even edge contact counts. Locked cards and cards already in another group stay put. When dragging a card into or out of a frame, move its centre across the frame boundary.
- Double-click the group header to manage members, **Fit to contents**, collapse the frame, add a note or **Ask about group**. Use **Canvas group** to nest groups explicitly. Group membership preserves mind-map parents, evidence links and scene relationships.
- Select the group and choose **Lock**. Members stay in place during individual drags, multi-selection, resizing and collection reordering. They can still be previewed. Select an inherited padlock to find the responsible group. **Unlock** removes that group’s protection while preserving individual locks and locked subgroups. Only group membership passes on a lock. A research link alone does not.
- Choose **Ungroup and keep cards** or press **Ctrl/Cmd + Shift + G** to release a selected group. On touch screens use the **+** menu and inspector controls.

## Card editors

| Card | What you can do |
| --- | --- |
| Note | Format text, make lists, quote a passage and preview Markdown. |
| Task | Check off individual items, track progress, set a deadline, priority and assignee. |
| Web link | Enter a URL and excerpt, extract text from a saved article, or record publication details. |
| Reference and PDF | Read a local PDF, record page numbers and attribution, and copy a citation. |
| Question | Assign research, record an answer and change its status. |
| Claim | Link supporting or contradicting evidence and record the review outcome. |
| Quote and Clip | Edit speaker, original and translated lines, in and out points and producer notes. |
| Scene | Plan a location, time of day, target duration and associated shots. |
| Shot | Specify framing, angle, movement, lens and duration. Append camera details to a shot prompt. |
| Story | Prepare a script and estimate reading time for English and Chinese text. |
| Image, Video and Audio | Preview or replace the attachment and record media-specific details, credits and usage rights. |

## Try an interview-to-storyboard workflow

1. Choose **Import → Try sample project files → Transcriber demo → Open as new board**. The same example is in the examples folder. A real Transcriber project export works through **Choose a project JSON file**.
2. In the prompt bar, enter “Show only quotes in a table, export to First Cut”. Use the arrow to build the workflow. Open **Configure** to change the source, types, layout or destination.
3. Run the input, filter and view steps. The demo contains 19 cards, including three bilingual quotes. Review each excerpt, speaker and time range. Read the original and translation side by side in Table. Edit the text or add visual instructions for a shot prompt.
4. Choose **Back to workflow → Approve → Review export**. Reorder or exclude shots, then choose **Download JSON**. Save your current First Cut project before loading the new file. First Cut gets an idle storyboard draft. Image generation stays off.
5. Try the First Cut demo in **Mood board**. Choose **All** to include both scenes and all four shots, including any missing visuals. Open **Mind map** to see the scene branches. Use **Export → Transcriber** to create a new Story draft.

You can also start with a file input using “Import Transcriber, show only quotes in a table, export to First Cut”. Pick a JSON file when the first step requests it. During an import step the imported cards are added to the open board. To avoid mixing projects, begin with a blank board. Step changes can be undone within this session.

## Research and mind mapping

- Press **N** for a note, **C** to connect cards and **F** to fit. Double-click a card to edit it. Click a line to describe how two sources relate. Use the plus menu to add claims, questions, quotes, scenes and groups.
- Shift-click to select more cards. Shift-drag draws a selection box. Pan with Space and drag. Zoom with a wheel or pinch. Press **Ctrl/Cmd + Z** to undo and add Shift to redo.
- In Mind map, select a card and use **Tab** to add a child or **Enter** to add a sibling. Collapse branches with the arrows. The automatic layout keeps freeform positions intact.
- With local rules, try “Show only quotes in a mind map” or “只看镜头，生成表格并导出 CSV”. The offline planner recognises specific instructions and outlines. For synthesis, enable a model and select the source cards.
- To analyse an imported project with a model, try “Import Transcriber, use only quotes, summarise the evidence in a mind map and export to First Cut”. Check the imported text in the AI step before requesting the plan. Verify cited material and translations.

## Project formats and limits

| Format | What travels |
| --- | --- |
| BlankSpace V2 | Board, links, attached files and workflow definition. Remote media remain links. Reopening a saved board in the same browser preserves progress. Importing a JSON backup resets approvals and starts its workflow at step one. |
| BlankSpace 4.x | Reads original templates and saved boards. Rich text becomes plain text and website embeds become links. Keep an original copy for precise formatting and legacy features. |
| Transcriber | Reads Transcriber project version 1 and supported older snapshots. Shows sources, cues grouped into passages, clips and Story rows. Exports new offline Story drafts. Relink the original media. Edited text can become a planned Story card. |
| First Cut | Reads portable version 3 and earlier shot lists, including supported inline images. The importer warns when browser-only files need relinking. Exports new version 3 storyboards with scene headings, prompts and image references. Generation history and settings stay in First Cut. |
| CSV | Exports UTF-8 text with source links, group names, time ranges, speakers, tags and translations. Timeline events get their own rows with source links and frame rates. |

**Save a backup with Export → BlankSpace project.** IndexedDB is local to a browser profile and origin. Hosted, file and localhost copies have different storage. Switching devices, clearing site data or changing ports requires a backup to transfer work. Use one editing tab per board. Large media can exhaust browser storage or memory when exporting JSON. If a save warning appears, export before closing. Displaying remote images, playing linked recordings and opening external documents can contact their hosts.

First Cut and Transcriber exchange project files with BlankSpace. Back up your work and open the export as a new project in the receiving app. Real-time co-editing, automatic updates to the source apps, remote job execution and web search are outside this release.

## Code layout

- `src/model.ts` defines the versioned card graph, layout helpers and workflow types.
- `src/schema.ts`, `src/legacy.ts`, `src/firstcut.ts` and `src/transcriber.ts` parse project data separately from UI and browser storage.
- `src/projects.ts` handles IndexedDB, media and downloads. `src/main.tsx` coordinates history, selection, views and input.
- `src/timeline.ts`, `src/groups.ts` and `src/nodes.ts` contain the event, membership and editorial logic.
- `src/capture.ts` handles pasted text, media attachments and excerpt sources. `src/media.ts` handles playback ranges. `src/newsroom.ts` creates the 17-card demo.
- `src/PdfReader.tsx` renders PDF pages and captures selected passages. `src/resize.ts` manages Canvas and Mind map dimensions.
- `src/mapView.ts` builds a temporary map of the selected cards. `src/collectionState.ts` keeps collection filtering and ordering separate from the board. `src/AssetPreview.tsx` prepares thumbnails as they approach the viewport.
- `src/Surface.tsx` handles pointer gestures, viewport culling and SVG connections. Cards, inspector, collections and the workflow panel have dedicated components.
- `src/workflow.ts` constructs and advances reviewable steps. `server.mjs` is the optional local or hosted AI service.
- `tests/` covers migrations, native file exchange, layouts, approval steps and model response validation. Provider tests use mock responses.

The branch keeps the previous interface as `classic.html`. The original is also available on the [main branch](https://github.com/XsleuthX/BlankSpace/tree/main). Runtime dependency notices are in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
