# BlankSpace 2.1

BlankSpace is a local-first research canvas for video teams. Arrange interviews, questions, sources and visual references on one board. Switch between Canvas, Mind map, Table, Mood board and Workflow to work with the same cards.

## Open BlankSpace

- **Windows with OpenAI** — Extract the release ZIP, install Node.js 22.18 or newer and double-click `Start-with-OpenAI.cmd`. Enter the API key at the hidden prompt. In **Settings → Workflow planner**, select **OpenAI → Test & use model**. The test makes a small billable request. [AI setup](AI.md) covers the server, other providers and privacy.
- **Local without AI** — Run `Start-BlankSpace.cmd`. It opens [BlankSpace on this computer](http://127.0.0.1:4177/). Alternatively, open `dist/index.html` in the release ZIP after extracting it. The single-file version includes fonts, illustrations and the local planner. Export a backup before closing, especially when using a file URL.
- **GitHub Pages** — The compiled frontend is in `docs/`. See the [publishing guide](PAGES.md) for the branch settings, rebuild command and hosted API option.
- **From source** — Use `npm ci`, `npm test`, `npm run build` and `npm start`. Use `npm run dev` while editing the frontend. Start the Node server with the built app to exercise local AI.

Choose the board title to create a blank board, rename it, switch boards or browse templates. The Tokyo projects use fictional interviews and AI-generated reference images.

## Try the Timeline and Group demo

Open **+ → Timeline demo**. This creates a separate board. Click the **Interview** marker. Change its timecode and select **Use source start time** to bring back the quote’s original start. Select the linked title to reveal the quote. Drag the **Opening sequence** header and the two images and quote move with it. Collapse the group, expand it, or use **Ungroup and keep cards** to release its contents.

### Timeline

- **History** accepts years, months, dates and BCE dates. **Project** uses calendar dates. **Media** accepts a number of seconds, a clock time or a non-drop timecode such as `00:01:12:08`. Frame rates are 24, 25, 30, 50 and 60 fps. Switching to a different frame rate rounds frame-based values to the nearest new frame.
- Choose **Add event**, fill in a title, time, details and source URL, then link cards or media. Open an attached file or copy the start of a linked clip. In **Equal spacing**, drag a marker to reorder events or use **Sort**. With **Proportional** spacing, dragging a marker changes its date or time.
- After a Transcriber import, add a timeline. Choose **Use timed cards** to turn up to 24 unlinked quotes and clips into events at once. The editor shows the count. This replaces only the three untouched starter milestones. **Append** retains edits. Repeat for further batches. Times are relative to each recording, so two different interviews can start at zero. An event copies the excerpt when created and keeps a link to the source. Use the source-time button to resynchronise an edited start.
- Importing a classic board preserves its original timeline shape. Choose **Upgrade timeline** on the inspector to migrate markers and linked groups. Dates will need to be entered for markers that have only a position.

### Group

Shift-click cards or Shift-drag a selection box. Use **Group** or **Ctrl/Cmd + G**. You can also create an empty group and drag cards into it, pick members by name or set **Canvas group** on a card. Drag a card outside its frame to detach. Double-click the frame to manage members, fit its bounds, collapse it, add a note or select the group for an AI prompt. Groups can nest. Locked cards stay in place.

**Ctrl/Cmd + Shift + G** releases the selected group. Grouping leaves mind-map parents, evidence links and scene hierarchy intact. On touch screens use the **+** menu and the inspector controls.

## Card editors

| Card | What you can do |
| --- | --- |
| Note | Format text, make lists, quote a passage and preview Markdown. |
| Task | Check off individual items, track progress, set a deadline, priority and assignee. |
| Web link | Enter a URL and excerpt, extract text from a saved article, or record publication details. |
| Reference and PDF | Add a page number and attribution, then copy the assembled citation. |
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
3. Run the input, filter and view steps. The demo contains 19 cards, including three bilingual quotes. Review each excerpt, speaker and time range. Edit the text, or add visual instructions to turn a quote into a useful shot prompt.
4. Choose **Back to workflow → Approve → Review export**. Reorder or exclude shots, then choose **Download JSON**. Save your current First Cut project before loading the new file. First Cut gets an idle storyboard draft. Image generation stays off.
5. Try the First Cut demo in **Mood board**. It includes two scenes and four shots. Open **Mind map** to see the scene branches. Use **Export → Transcriber** to create a new Story draft.

You can also start with a file input using “Import Transcriber, show only quotes in a table, export to First Cut”. Pick a JSON file when the first step requests it. During an import step the imported cards are added to the open board. To avoid mixing projects, begin with a blank board. Step changes can be undone within this session.

## Research and mind mapping

- Press **N** for a note, **C** to connect cards and **F** to fit. Double-click a card to edit it. Click a line to describe how two sources relate. Use the plus menu to add claims, questions, quotes, scenes and groups.
- Shift-click to select more cards. Shift-drag draws a selection box. Pan with Space and drag. Zoom with a wheel or pinch. Press **Ctrl/Cmd + Z** to undo and add Shift to redo.
- In Mind map, select a card and use **Tab** to add a child or **Enter** to add a sibling. Collapse branches with the arrows. The automatic layout keeps freeform positions intact.
- With local rules, try “Mind map of Night shifts: Interviews, Evidence, Locations” or “只看镜头，生成表格并导出 CSV”. The offline planner recognises specific instructions and outlines. For synthesis, enable a model and select the source cards.
- To analyse an imported project with a model, try “Import Transcriber, use only quotes, summarise the evidence in a mind map and export to First Cut”. Check the imported text in the AI step before requesting the plan. Verify cited material and translations.

## Project formats and limits

| Format | What travels |
| --- | --- |
| BlankSpace V2 | Full board, links, media and workflow definition. Reopening a saved board in the same browser preserves progress. Importing a JSON backup resets approvals and starts its workflow at step one. |
| BlankSpace 4.x | Reads original templates and saved boards. Rich text becomes plain text and website embeds become links. Keep an original copy for precise formatting and legacy features. |
| Transcriber | Reads Transcriber project version 1 and supported older snapshots. Shows sources, cues grouped into passages, clips and Story rows. Exports new offline Story drafts. Relink the original media. Edited text can become a planned Story card instead of a source clip. |
| First Cut | Reads portable version 3 and earlier shot lists, including supported inline images. The importer warns when browser-only files need relinking. Exports new version 3 storyboards with scene headings, prompts and image references. Generation history and settings stay in First Cut. |
| CSV | Exports UTF-8 text with source links, group names, time ranges, speakers, tags and translations. Timeline events get their own rows with source links and frame rates. |

**Save a backup with Export → BlankSpace project.** IndexedDB is local to a browser profile and origin. Hosted, file and localhost copies have different storage. Switching devices, clearing site data or changing ports requires a backup to transfer work. Use one editing tab per board. Large media can exhaust browser storage or memory when exporting JSON. If a save warning appears, export before closing. Remote images may contact their hosts when displayed.

The integrations exchange files. This release has no shared live editing, remote job execution, web search or automatic updates to the source apps. Choose a new project in the receiving app after backing up any current work.

## Code layout

- `src/model.ts` defines the versioned card graph, layout helpers and workflow types.
- `src/schema.ts`, `src/legacy.ts`, `src/firstcut.ts` and `src/transcriber.ts` parse project data separately from UI and browser storage.
- `src/projects.ts` handles IndexedDB, media and downloads. `src/main.tsx` coordinates history, selection, views and input.
- `src/timeline.ts`, `src/groups.ts` and `src/nodes.ts` contain the event, membership and editorial logic.
- `src/Surface.tsx` handles pointer gestures, viewport culling and SVG connections. Cards, inspector, collections and the workflow panel have dedicated components.
- `src/workflow.ts` constructs and advances reviewable steps. `server.mjs` is the optional local or hosted AI service.
- `tests/` covers migrations, native file exchange, layouts, approval steps and model response validation. Provider tests use mock responses.

The branch keeps the previous interface as `classic.html`. The original is also available on the [main branch](https://github.com/XsleuthX/BlankSpace/tree/main). Runtime dependency notices are in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
