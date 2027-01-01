# BlankSpace 4.2.0 · Research and visual production

[Open BlankSpace on Render](https://blankspace-studio.onrender.com/)

BlankSpace is a local-first research canvas for video teams. Arrange interviews, questions, sources and visual references on one board. Switch between Canvas, Mind map, Table, Mood board and Workflow to work with the same cards.

**First visit?** Choose **+ → Newsroom demo** to open a separate board with all 20 card types. Try the [17-card field test](USABILITY.md) to follow a story from source material to an edit.

## V4.2 · Research quality and canvas design

Choose **Research → Tools → Build board → Director**. Give the model the outcome you want, the audience and any real constraints. Leave creative direction on Automatic to let the model choose the structure. Each provider still needs its own key. The review screen shows the maximum number of requests.

- **Citations.** A numbered link badge opens the source list for that card. Select a card to see its evidence wires or turn on **Show source wires** for the entire page. The display filter preserves links for editing, collaboration and export.
- **Editable tools.** New designs recognise timed rows, labelled amounts, CSV, inline chart tables and shot lists. Budget subtotals and totals are excluded from allocations. Proposed scene timings within 20% of the target can be adjusted proportionally and flagged for review. These conversions apply to new drafts. Importing an old project preserves the original.
- **Evidence.** Selecting Director for a new web board enables a separate primary-source check. You can turn it off before sending. It uses up to one extra provider request for up to three key facts. When history, card text or attachments are included, the second search uses the brief alone. Inspect the source links yourself before relying on any assessment. A model can miss or misread a source.
- **Media.** Review the proposed public terms per scene. Searches can use Commons, Openverse and Wikipedia to find attributable Commons thumbnails. You can opt in to a related reference when the lighting is unknown. These are labelled and excluded from shot frames. A publisher check is optional and requests the displayed page or PDF from your browser. PDF headers confirm file format only. YouTube thumbnails do not prove playback. Browser restrictions or a lack of suitable matches can leave gaps.
- **Composition.** Large sets of cited web pages move to a dedicated Sources section. Layout prioritises the reading sequence, paired scenes and scripts, and reducing visible wire crossings. Use **Complete this board** to preview a reflow on an eligible existing design.
- **Review.** The final preview separates unresolved issues from ordinary notes. Refine the brief or acknowledge the problems before adding an incomplete draft. Local checks cannot guarantee factual accuracy, permissions, arbitrary date and number formats or source availability.

### Testing

Run `npm test`, `npm run build` and `npm run build:pages`. The V4.2 fixtures include financial and non-financial tables, multi-day schedules, source filtering, multilingual creative briefs, charts, conflicting evidence, media probes and round trips. Simulated provider responses test the application, independent of live model quality.

## V4.1 · Complete this board

Open **Research → Tools → Complete this board** or start the prompt with “Complete this board”. Use the page or selected cards. Choose individual searches, review public text and approve up to 12 at a time. Select **Plan with** to ask a connected model for search suggestions. This sends only the displayed row labels, search text and instruction. Review results, deselect unwanted additions and apply once. Undo restores the batch. A page edit while you are reviewing requires a fresh review.

- For a new board, use **Build board → Director**. Enable desired media types, check the public topic and edit the individual queries. Clear a query to skip it. Additional format suggestions appear only for enabled types. A failed extra search leaves no filler card.
- Openverse and Wikimedia image queries can use two optional alternatives, including a local-language term. For a linked publisher, the optional checkbox allows a direct credential-free browser request to that public HTML page and same-origin images. Cross-origin restrictions, redirects, page size and missing image descriptions can prevent extraction. Open the linked article manually if needed.
- Matches use title, subject, time-of-day labels, preview size, aspect ratio, attribution and licence metadata. Treat these as leads. Check the actual subject, permission and credits. A thumbnail cannot establish video playback. PDF URLs may need a separate viewer. A reference still in a shot remains separate from attached production footage.
- Eligible, unlocked V4 design pages can preview a full reflow. This replaces manual wire routes. Other repairs keep existing positions. Selecting specific cards limits changes to those cards and their new references.
- The planner checks meal windows against day boundaries, allows multiple scene targets and flags factual gaps separately from creative drafts. Independent evidence, catalogue and media work can overlap. Each approved search may contact an external service. Paid provider calls can incur charges.

For a repeatable test, use a new private project, no cards or chat memory, the same prompt and public topic, the same media types and the same diagram preference for each provider. Compare approved search terms, time excluding review, agreement with source pages, actual preview loads and scene links. Run `npm test`, `npm run build` and `npm run build:pages` before release.

## What's new in 4.0

Choose **Research → Tools → Build board**. Describe the outcome in plain language. Review the context, provider and maximum request count before submitting. You can still select the earlier one-page or multi-page research formats in the brief drawer.

- **Quick** aims for a small set of editable cards. **Creative** chooses a concept, layout, native card types and connections. **Director** adds a review of the draft geometry and content. Optional visual review sends the connected model a schematic with titles and text. It does not upload the actual workspace or render remote photos.
- Use **Creative direction** to choose an editorial style or describe your own. Right-click blank canvas space or use the preview to save a local design reference. Only structural information, relative sizes, colour values and the connection pattern are supplied to the model.
- BlankSpace builds native cards and connectors from validated instructions. The five layout choices support ordered sequences, compact grids, columns, galleries and collision-checked grid positions. A story can use any number of acts within the section limit. Shot cards stay inside scenes.
- Media searches are per card. Review and edit public terms or skip retrieval entirely. Empty media cards remain editable cues. A result is a remote lead. A loaded thumbnail does not establish video playback, publication rights or subject identity.
- Check the draft before saving. Budget and timing checks only cover recognised forms and supplied data. Event hours are checked when opening and closing values are provided. A valid citation marker alone cannot establish truth, consent or access.
- **Compare runs** in the preview can keep numeric metrics and the model label locally for up to twelve runs. Use the same assignment, scope, web settings and design mode. Timing excludes the pause to approve public media terms. No other model runs automatically.

### Release checks

Run `npm ci --include=dev`, `npm test`, `npm run build:pages` and `npm run build`. The design suite includes generated fixtures for itinerary, investigation, campaign, comparison and history assignments across provider adapters. These tests exercise software behaviour. They do not measure live editorial quality or spend API credits.



## What's new in 3.9

Choose **Research → Tools → Build board**. Interactive canvas works across DeepSeek, OpenAI and Claude. Review the public media keywords, formats, correction option and maximum paid requests before sending. Clear the keywords to skip the independent media search. Provider access, tool availability and rate limits vary.

- A story arc connects a question, a reporting lead, a turn and a payoff. Scenes are grouped by act. Matching citations sit alongside the script when space permits. Check access and evidence with the original publisher.
- The app looks for images through Wikimedia Commons and Openverse. Missing video and document links can use focused searches on the selected provider. These searches use the displayed topic without your private canvas, history or snapshots. Remote previews can reveal your IP address to their hosts.
- A loaded photo or YouTube thumbnail confirms an image response only. PDF links require review. Media remains remote. Embedding, file access and usage rights are separate checks. Empty cues are marked separately.
- A single optional text correction can address planning gaps. BlankSpace checks timing, schedules, estimated totals, act structure and missing cards, then retains the original when the revision fails its checks. A human still needs to verify factual accuracy.

## What's new in 3.8

Connect DeepSeek Flash or V4 Pro. In **Research → Tools**, select **Build board**. Itineraries and storyboard prompts preselect **Interactive canvas**. You can also choose it under **Brief and research options → Board layout**. Review the request count, then review the cards before saving. Use **Topics** to jump between sections.

- Research comes first. A separate text request proposes the editable layout. BlankSpace places the cards and links locally. Sources must match the provider's returned results. Check factual claims, permissions, estimated costs and travel times before use.
- Daily timelines, scenes with nested shots, host drafts, tasks, a palette and connected budget charts appear when the model supplies relevant fields. Labelled media slots need files. The layout pass cannot generate footage or clear rights.
- When DeepSeek skips web search or provides no matching citation, a board request can retry once within the displayed maximum. Invalid layouts fall back to the original research draft. No additional provider key is needed.

## What's new in 3.7

- Open **Why is Singapore getting hacked?** to import Story Edit 02 as a separate project. No key is needed.
- **Tools** holds web search, attachments, board building and context. **Ideas** offers prompts and the example.
- Choose a provider and model in **Workspace settings**. OpenAI, Claude and DeepSeek can search and create boards. For DeepSeek image input choose Flash.

## What's new in 3.6

1. **One-page canvas.** Ask for one page or choose the layout in the production brief. Change layouts in preview without another request. Each scene groups its visual, editable presenter copy, evidence and direction. Use Topics to zoom, or Focus script to read the presenter text. Story Desk reads the same cards. An empty, untouched starter page can hold the result.
2. **One recording script.** The video agent follows an outline in order. It checks matching timecodes and citations before promoting alternate desk takes into the script. Review proposed edits before saving. Rejected or unresolved changes need editorial review.
3. **Recording time.** A single bundled shortening pass can use one of the approved requests for overlong scenes. It reserves pauses, expert answers and demonstrations before allocating voice time. Story Desk estimates timing again from the edited words. Rehearse before recording.
4. **Evidence and visual review.** Equivalent URL encodings share a record while distinct PDF pages remain individually reviewable. Bounded production questions can be checked locally. Scene titles, visual cues and a shared reference area make the running order easier to follow.

For public web research choose Build board, Web, No cards and Memory off, then select Research agent during review. Review the estimated request limit and source rights before production. Model output can vary and still needs human verification.

## What's new in 3.5

1. **Revisions and pages.** Approve a research follow-up, then choose where to save it. Create revision opens a new sibling project in a common folder by default. Only the selected conversation chain follows it. Compare versions in the assistant. Append keeps both sets together. Replace moves the original set to Trash when the original is uniquely identifiable. Existing projects are left in place. Open Pages to select a research set, search, filter by view, Shift-select a range or select all visible pages. Move, duplicate, clear and delete take a separate confirmation. Use the empty-canvas context menu for quick page actions. Move or duplicate a complete research set to preserve navigation links. Clearing keeps a backup. Restore it into an untouched blank page or as a separate page if you have started editing again. Trash is browser-local and excluded from exports. Leave live editing before managing pages.
2. **Color Palette.** Use the picker, HEX, RGB or HSL. Reorder and name swatches, use harmonies or sample a wired image. Eyedropper availability depends on the browser. Apply a color to unlocked cards or export PNG, CSS or JSON. The optional palette prompt requests text suggestions.
3. **Data table and Chart.** Replace the sample data. Paste CSV or tab-separated data with a header, up to 200 observations and 12 columns. Wire a table and palette to a chart to drive its data and colors. Use one source of each kind. Review web research proposals, units, dates and original documents before applying. Source markers identify links, they do not verify the numbers. Manual edits flag rows to recheck. Use two numeric columns for scatter, From/To/Value for acyclic Sankey flows, and multiple numeric series for stacked bars. Timeline plots steps in input order. Use English / 中文 labels, adjust chart design and export SVG or PNG. An approved numeric story graphic can be copied to an editable chart. Changes to that copy leave the script and its original audit intact.
4. **Image.** Start with a blank card. Attach, paste or search for a picture, or review a paid OpenAI generation. Only Confirm generation sends the generation request. Review the prompt, style, variations and any checked references. Browser access to remote images depends on the host. Check attribution and usage rights. Generated pictures are illustrations. Keep a copy of any important alternative. The last 12 versions are local to this browser, page and card. Exports carry the current asset only. Wire an image or chart to a Scene to add a snapshot as a shot.

The research engine now budgets guest answers, demonstrations and pauses independently of narration. It checks page conflicts even on partial matches, separates narrowly defined production cues from factual claims and can split larger correction checks into parallel requests within the approved budget. A recent check can be reused for an unchanged single-page historical PDF claim when its source is found again within 30 minutes. New facts, changed wording, current advice and graphics still require review. Always inspect the underlying evidence before recording.

## Story desk

On a generated story map open **Story desk** beside Topics. Browse scenes on small screens, read the continuous script from the current scene pages, inspect the original AI claim assessments and open grouped scene sources. Reopen the desk after editing to reload narration. Claim assessments are a snapshot of the original draft. Check later edits yourself.

The agent reviews its draft for coverage, pacing, story resolution and unsupported claims. Web checks cover narration, evidence, picture cues and graphic copy in batches of up to 48 rows. Supported fixes are checked again before application. Resolve any HOLD markers before recording. Expand changed rows in Story desk to compare the earlier text and assessment. Missing or ambiguous results stay open. A model match is a lead for a human editor. The app draws comparisons, timelines, process diagrams and charts locally. A graphic needs a matching document assessment that repeats each displayed figure. Unsupported graphics are replaced with labelled shooting cues. Keep an eye on units, denominators, dates and visual rights.

## Research agent

Connect a supported model in Settings. In Research → Tools, select **No cards**, switch memory off and leave snapshots empty. Choose **Build board** with **Web** on. Type a question, open the request review and enable **Research agent**. Edit the suggested brief and select the media types worth finding. Confirm the displayed request budget to begin.

The agent uses a separate web search to check initial findings against current records and seek contradictory evidence. It looks for selected media, then drafts from those collected sources. A run starts with a budget of 11 paid requests plus one per selected media type. You can approve additional groups of four requests for long scripts. Model and web tool charges vary. Cancel stops remaining requests. An earlier request may still be billed.

Review the **Research log** before adding pages. It lists stage outcomes, original evidence, claim checks and scene coverage. A cited claim still needs editorial review. When a source search fails, the log identifies the gap. If final writing fails, review the original findings. Media links are leads and require availability and rights checks. The app saves chat locally. Exported projects contain the board and scene graphics, claim assessments, editorial notes and a short run summary. They exclude API keys and the raw research log.

### Follow up on a board

Choose **Refine result** on a public agent reply. With a research provider and Web on, the agent inherits the brief and media choices. It receives the selected public script, the original question and up to 24 referenced sources as context. The current request takes priority. Adding cards or snapshots switches to ordinary refinement. Review changed lines and sources, approve the revision, then add the new pages. The previous pages stay intact. This workflow starts from the saved chat response. Manual changes to canvas cards are separate.

**Story desk** includes six locally drawn illustration themes, each paired with the scene diagram or an alternative shooting cue. The Script tab estimates delivery at 120 words or 240 Chinese characters per minute. A typical scene reserves three seconds of pause, plus twelve for an expert answer and ten for a demonstration when indicated by its title or picture direction. Short scenes use smaller allowances. The estimate is a prompt for a timed read.

Use **Claims** to filter recording issues, graphics, production cues and repairs. Simple production-only directions are classified locally. When an audit suggests a replacement document, the agent checks the exact line again. For a proposed PDF page it requires the same page in the recheck. Verify the original yourself before recording. Media searches and verification batches can overlap in groups of up to three. Use elapsed time in the log, since individual stage times overlap.

## What's new in 3.4

- **Revised stories get a fresh media search.** Refine result searches each enabled format again, even with a full source list. Review changes to document, image and video leads before approval. Scene matching uses shared words. Check relevance, availability and rights before use.
- **PDF checks include the page.** An ambiguous or missing page keeps a PDF claim open. A proposed page correction requires a second check of the line and page. Confirm the page in the original PDF yourself. The model can misread page labels.
- **Production cues and timing.** Simple staging instructions can pass locally. Check their wording separately from web evidence. For eligible video briefs the agent drafts and edits in one request with a separate edit as a fallback. Preliminary verification can run alongside media discovery. Up to three batches of claim checks run concurrently.
- **Editorial review.** Before adding a draft or approving a revision, expand the review to see recording issues, changed scenes and dropped sources. Reopen it in Story desk → Review. These are checks of the generated draft. Later edits are outside the snapshot.

## Choose a research model

With a personal OpenAI connection, choose a model inside **Research → Tools**. The default follows Settings. Try **GPT-6.2 Sol** for a first pass or **GPT-6.3 Astra** for difficult claims. This choice leaves Story Assembly and Workflow alone.

## Research a topic

Choose **Research → Ideas** to find the seven-minute Singapore explainer. Review the import, then open **Story desk** to read all six scenes.

1. Connect OpenAI, Claude or DeepSeek in Settings. Open **Tools** and choose **Build board** to enable **Web**. Check the card scope, memory and snapshots before sending.
2. Give the place, question, time period and kinds of evidence you need. For example, “How does Bishan–Ang Mo Kio Park handle stormwater? Compare PUB’s design claims with independent measurements. Find a report, a photo and historical footage. List the questions we still need to ask.”
3. Select any missing formats to search for with **PDF**, **Image** or **YouTube**. On **Review before sending**, edit the assignment, audience, depth, visuals and evidence priorities. The suggested brief is generated locally from your question.
4. Optionally choose **Check updates in a second web search**. This looks for corrections, newer statements and conflicting evidence. Treat its findings as leads. Check the dates and claims against the originals. With cards, memory or attachments, this search gets the brief alone. Otherwise it can also check the first draft.
5. Check the request count before sending. A board uses one initial request, up to one additional search per requested missing format and one optional update check. With Research agent off, at most five requests can run. Model and web tool usage can incur charges. Cancel stops subsequent searches. Earlier requests may still be billed.
6. Check **Evidence review** and the proposed pages. Use **Refine first** for a revision or **Add pages** to save. **Back** leaves the response in chat. **Preview board** on a saved response repeats the layout step locally.
7. Longer replies open on an overview. Timed chapters get a story map. Use **Open notes** to inspect the evidence and **Topics → Back to overview** to return. Use the page list for supporting materials, reporting questions and continuation pages. Short replies can fit on one page.
8. Follow a finding’s wire to its source. Repeated links share a card on the same page. Only provider citations create web source cards. A citation alone cannot establish relevance, accuracy, availability or permission. Mark a source **Useful**, **Off topic** or **Disputed** as you check it. For PDF review status, edit the card.
9. **Find images** searches Openverse by public keywords without a model key. Choose up to eight photographs to attach in a group on the current page. Select a card first to link the group to it. Review original files, credits and licence conditions before use.

Media stays linked. Some thumbnail requests go to Wikimedia, Openverse and YouTube when the page is viewed. Click to load a remote PDF or YouTube player. If the host restricts previews, use the original link. Review the video itself before quoting it. The app does not automatically watch videos, download a document collection or check reuse rights.

## Refine a saved Story

Choose **Workflow → Create Story Assembly → Refine existing Story**. Pick a linked BlankSpace sequence in your open Transcriber project. You can also start with “Refine my Story Assembly. Keep the opening, shorten the second soundbite, and end with a contrasting voice.”

Check the selected clips and recordings before submitting. You can include extra recordings from the same track. Each pass uses your OpenAI key. Check the duration and changes, ask for another revision, or return to the previous draft. **Review in Transcriber → Check original clips → Approve & update Story** replaces only the selected sequence. See [scope and limitations](TRANSCRIBER-BRIDGE.md).

## Refine a research result

In **Research**, choose **Refine result** on any saved reply. Try “Keep the evidence, challenge the main assumption and add a Singapore angle.” Review the outgoing request. Refinement includes the selected answer, its questions and source labels. Earlier chat and additional cards are excluded by default. Add sources or new visuals if the model needs original evidence. Enable Web for fresh searches with OpenAI.

Read the highlighted changes, open **Original result** to compare, or continue prompting against the proposal. **Approve revision** adds a separate result to the local conversation. **Discard revision** leaves the original unchanged. Choose **Preview board** on the approved result and confirm the pages you want to add. Pages created from earlier results are independent. Chat keeps up to 40 turns in this project on this device.

## Assemble soundbites

Keep a Transcriber project with timed interviews open in the same browser. Choose **Workflow → Create Story Assembly**, or prompt “Compare these interviews and select soundbites for a 90-second opening. Start with a personal account and end with a contrasting view.”

Choose up to eight recordings from one track. Review the transcript selection, choose a model and confirm the paid request using your OpenAI API key. Check the dialogue and surrounding context. Reorder or remove clips, then review the original cues in Transcriber. **Approve & create in Story** appends linked Interview rows to that project in one undoable edit. [Limits, privacy and troubleshooting](TRANSCRIBER-BRIDGE.md).

## Connect an interview

Open your project in [Transcriber](https://transcriberv2.onrender.com/) in the same browser profile. In BlankSpace choose **Import → Connect Transcriber**. Pick a recording, select cues and review the changes. You can also start from **Workflow**. Open the inspector on a linked quote to jump back to the cue or refresh the linked quotes on this page.

## Edit a page together

On Render, choose **Share → Start live session** and send a trusted teammate the editor link. Host changes save locally. Guests can export a copy. The free service keeps rooms in memory. Leave the host tab open and end the session when finished. Uploaded files stay on their original device. See [session limits, access and privacy](LIVE.md) and the [Transcriber connection](TRANSCRIBER-BRIDGE.md).

## Try the new controls

- **Connect and reroute.** Hover over a card or select it to reveal four ports. Drag a port to another card or one of its ports. Drag a wire to bend it. Click or right-click the wire for options. Canvas and Mind map keep separate routes and placements. A new connection is shared.
- **Move a selection.** Shift-click the cards or Shift-drag a box, then drag any selected card by its title. Locked members stay put. Right-click a card, a selection or an empty spot for actions that apply there. Right-click an empty spot in Mind map to reset manual placement.
- **Edit in place.** Open a card and start with the fields at the top. Expand **Other Options** for specialist fields. On a video, drag the thin track to seek. Click the chevron by the speaker to open the vertical volume slider. Some devices require their hardware volume controls.
- **Plan a Scene.** Add a Scene and choose **Add shot**. Click the frame to attach media and the caption to edit the shot. Drag the numbered grip or use the arrows to reorder. The header totals the durations. Choose **Other Options → Scene** on a shot to move it. Existing shots with a Scene parent appear inside it on Canvas. Standalone shots remain accessible. Table, asset views and First Cut export retain individual shot records.
- **Build a research board.** In Research → Tools, enable **Web** for current sources. **Attach visuals** adds up to three chosen snapshots. Select **Build board** and review the request before sending. Preview the proposed pages and check the sources before adding them. Start with a public topic and check the originals before publishing.

## Open BlankSpace

- **Render** — The public site builds from `blankspace-v2.3` with `npm ci --include=dev && npm run build:pages` and publishes only `docs/`. Render serves the browser app. There is no shared API key or hosted project store. To move existing pages and media, export a BlankSpace project from the original browser and import it on Render. The local chat history stays on the original site. See [AI setup and privacy](AI.md) for provider options.

- **Local launcher** — Extract the release ZIP on Windows, install Node.js 22.18 or newer and run `Start-BlankSpace.cmd`. Open [BlankSpace on this computer](http://127.0.0.1:4177/). Use **Settings → Use my API key** for OpenAI, Anthropic (Claude) or DeepSeek. Choose **Connect** to avoid a test request. Tests and prompts may incur API charges.
- **Server credentials** — Run `Start-with-OpenAI.cmd` for a hidden key prompt, or configure an environment key and use the local launcher. In Settings select **BlankSpace server**, the model and **Test & use model**. See [AI setup and privacy](AI.md) for Claude, DeepSeek, Ollama, compatible providers and hosted access.
- **Standalone HTML** — Open `dist/index.html` in the extracted ZIP. Capture, media previews and basic workflow planning use no key. Direct AI requests depend on browser and provider permissions. Only enter keys in a trusted copy. Export a backup before closing, especially when using a file URL.
- **GitHub Pages** — The `blankspace-v2.3` branch includes the compiled frontend in `docs/`. See the [publishing guide](PAGES.md) for the branch settings, rebuild command and hosted API option.
- **From source** — Use `npm ci`, `npm test`, `npm run build` and `npm start`. Use `npm run dev` while editing the frontend. The local AI relay requires the Node launcher.

## Projects, pages and templates

Click the project name or BlankSpace logo to open **Project library**. Your existing boards appear as single-page projects under **Unfiled** when you open the new version in the same browser at the same site.

1. Choose **New folder**, name it and select a parent. A new folder becomes the destination for **New project**. Use the menu next to a project or folder to rename or move it. Search by project, page or folder name.
2. Use **New page** in the strip below the title. Pick a starting view and name the page. Select cards first to offer **Copy selected** alongside **Blank page**. The copy keeps relationships within the selection, including members of selected groups. Subsequent edits are independent.
3. Switch pages by clicking their tabs. On a phone, swipe the strip or tap **Pages**. Use **Pages** to reorder, rename or duplicate pages. With another project available, you can move a page there. A project retains at least one page. Confirm carefully when deleting. Undo applies to edits on the open page, and its history clears on a page change.
4. Choose **Save as template** in the library to capture the current project, including every page, style, attachment and link. Start the next episode by choosing the saved template in **Templates** and naming the new project. Workflow approvals reset in template copies. To create a clean production template, remove private sources from a duplicate first. The built-in templates and fictional demos remain available.
5. Choose **Export → BlankSpace project** to back up all pages and their layouts in one JSON file. **Import** restores the file as a separate project. Repeated imports receive a number. Choose **Current page only** for an older V2-compatible file. Import a single page or a supported Transcriber or First Cut project as a new project, a new page or additional cards on the current page.

A useful episode setup is **Fieldwork** on Canvas, **Story structure** in Mind map, **Source log** in Table and **Lookbook** in Mood board. Create more pages of any kind. Each page remembers its most recent view. Switching views on the same page keeps the same cards. For a second arrangement you can edit independently, duplicate the page.

### Colour and type

Select a card and choose the palette icon **Style**, or Shift-select several and use **Style selection**. The preview shows the first editable card. Pick one of eight coordinated schemes, or adjust fill, accent and text individually using the swatches or hex values. The editor warns about low contrast and can choose a readable text colour. Choose a font, 12–48 px size, bold or italic. Apply updates only the changed settings. **Reset** followed by **Apply** restores defaults.

Fonts include Inter, Serif, Mono, Rounded, Kai (楷体) and Song (宋体). Availability depends on installed fonts. Compact views limit very large type to keep controls readable. Styles affect authored text and card presentation. Original documents, media and playback controls retain their appearance.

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

Table and Mood board remember separate filters, searches, sort orders, manual arrangements, hidden cards, density and pages for each board in this browser. Mind map remembers its content filter and Links setting. Pan and zoom are temporary. A full project export preserves content, locks, sizes, media, filters, sort settings, manual order, visibility and tile density. Search queries, current result offsets and viewport positions stay out of the file. Hidden cards are still included. To undo a view-only change, move the card back, restore it or change the filter. Undo and redo apply to board edits.

## Work with recordings and documents

Open **+ → Newsroom demo** and play **Platform · Camera 02**. Then play **Departure · 3 s**. Both cards use the same eight-second video. The clip plays from second one to second four. **Room tone · Test signal** is synthetic audio. The **Shop owner** quote is a separate fictional interview.

1. Choose **+ → Upload**, drop a file on the canvas or create a blank media card and choose its file. For hosted media use **Direct file URL**. Use **Web link** for a watch page. Playback depends on the browser’s codec support and the host’s access rules.
2. On a video or audio card, set **In** and **Out**, then choose **Clip from range** or **Quote**. To borrow a recording for an existing clip or quote, choose **Use media from board** in the inspector. Each excerpt keeps its own range. After replacing a source file, choose **Detach recording** on each existing excerpt and select the updated source again.
3. Play, pause, scrub, adjust volume, mute or expand the player on the card. Play again after the out point to repeat the excerpt. Expand for the browser’s full controls. Drag the title to move the card. The canvas player requests the recording when you press play.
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
- Shrink an unlocked frame using its resize handle or exact dimensions. Orange minus markers identify members that will leave. On release, a fully excluded member leaves the group without moving or losing research links. A card touching the edge stays grouped. An excluded subgroup keeps its children. A separately locked member limits shrinking at its near edge. Undo restores the frame and memberships together.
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
| Shot inside a Scene | Specify framing, angle, movement, lens and duration. Append camera details to a shot prompt. |
| Story | Prepare a script and estimate reading time for English and Chinese text. |
| Image, Video and Audio | Preview or replace the attachment and record media-specific details, credits and usage rights. |

## Try an interview-to-storyboard workflow

1. Choose **Import → Try sample project files → Transcriber demo → Open as new project**. The same example is in the examples folder. A real Transcriber project export works through **Choose a project JSON file**.
2. Open the assistant at the bottom and choose **Workflow**. Enter “Show only quotes in a table, export to First Cut”. Choose **Build workflow**. Open **Configure** to change the source, types, layout or destination.
3. Run the input, filter and view steps. The demo contains 19 cards, including three bilingual quotes. Review each excerpt, speaker and time range. Read the original and translation side by side in Table. Edit the text or add visual instructions for a shot prompt.
4. Choose **Back to workflow → Approve → Review export**. Reorder or exclude shots, then choose **Download JSON**. Save your current First Cut project before loading the new file. First Cut gets an idle storyboard draft. Image generation stays off.
5. Try the First Cut demo in **Mood board**. Choose **All** to include both scenes and all four shots, including any missing visuals. Open **Mind map** to see the scene branches. Use **Export → Transcriber** to create a new Story draft.

You can also start with a file input using “Import Transcriber, show only quotes in a table, export to First Cut”. At the input step choose **Connect Transcriber** or select a JSON file. During an import step the imported cards are added to the open board. To avoid mixing projects, begin with a blank page. Step changes can be undone within this session.

## Ask the AI assistant

Open the assistant at the bottom and choose **Research** for a conversation about your material. Choose **Connect API** if you have yet to connect a model. For example, select a passage from a PDF and a translated interview quote. Ask “Where do the two sources agree? What still needs verification?” With **Memory** on, follow up with “Turn those gaps into five interview questions in Chinese.”

- Choose **Selected**, **This page**, **Whole project** or **No cards**. Type a question and press Enter. Review **Card text** and **Conversation history** when present, then choose **Send to** for your provider. The page and project choices can include cards hidden by a filter. Chat uses card text and metadata. Add transcript excerpts or PDF quotes to supply the underlying evidence. Web search and selected image previews are opt-in for OpenAI.
- **Add note** saves a reply to the current page. **Use in workflow** takes it to the planner for review. Check source references and approve workflow steps separately.
- Up to 40 recent exchanges are saved locally per project. **Memory** includes up to eight recent exchanges in the next request. Turn it off to exclude earlier messages, including when changing providers. Choose **Clear chat → Erase** to remove the local conversation. Conversations stay out of exports and templates. Replies copied to notes or saved workflows travel with other page content.
- Disconnect or reload to forget the model connection. [AI setup](AI.md) explains browser key risks, provider limits and how to keep credentials on the server.

## Research and mind mapping

- Press **N** for a note, **C** to connect cards and **F** to fit. Double-click a card to edit it. Click a line to describe how two sources relate. Use the plus menu to add claims, questions, quotes, scenes and groups.
- Shift-click to select more cards. Shift-drag draws a selection box. Pan with Space and drag. Zoom with a wheel or pinch. Press **Ctrl/Cmd + Z** to undo and add Shift to redo.
- In Mind map, select a card and use **Tab** to add a child or **Enter** to add a sibling. Collapse branches with the arrows. The automatic layout keeps freeform positions intact.
- In **Workflow** with local rules, try “Show only quotes in a mind map” or “只看镜头，生成表格并导出 CSV”. The offline planner recognises specific instructions and outlines. For synthesis, enable a model and select the source cards.
- To analyse an imported project with a model, try “Import Transcriber, use only quotes, summarise the evidence in a mind map and export to First Cut”. Check the imported text in the AI step before requesting the plan. Verify cited material and translations.

## Project formats and limits

| Format | What travels |
| --- | --- |
| BlankSpace 2.3 project | All pages, view settings, styles, attachments and links. Repeated files share one embedded entry. Imported workflows start again at review. |
| BlankSpace V2 page | Board, links, attached files and workflow definition. Remote media remain links. Reopening a saved board in the same browser preserves progress. Importing a JSON backup resets approvals and starts its workflow at step one. |
| BlankSpace 4.x | Reads original templates and saved boards. Rich text becomes plain text and website embeds become links. Keep an original copy for precise formatting and legacy features. |
| Transcriber | Reads Transcriber project version 1 and supported older snapshots. Shows sources, cues grouped into passages, clips and Story rows. Exports new offline Story drafts. Relink the original media. Edited text can become a planned Story card. |
| First Cut | Reads portable version 3 and earlier shot lists, including supported inline images. The importer warns when browser-only files need relinking. Exports new version 3 storyboards with scene headings, prompts and image references. Generation history and settings stay in First Cut. |
| CSV | Exports UTF-8 text with source links, group names, time ranges, speakers, tags and translations. Timeline events get their own rows with source links and frame rates. |

**Save a backup with Export → BlankSpace project.** This saves one project. Folder structure, the template library and conversation history are local. To transfer a template, make a project from it, export the project and save it as a template after import. IndexedDB is local to a browser profile and origin. Hosted, file and localhost copies have different storage. Switching devices, clearing site data or changing ports requires a backup to transfer work. Use one editing tab per board. Large media can exhaust browser storage or memory when exporting JSON. If a save warning appears, export before closing. Displaying remote images, playing linked recordings and opening external documents can contact their hosts.

First Cut and Transcriber accept file exports. Transcriber also supports direct quote imports and approved Story Assembly drafts. Back up your work and open the export as a new project in the receiving app. Automatic updates to source apps and remote job execution are outside this release.

## Code layout

- `src/workspace.ts` manages projects, folders, templates and pages. `src/projects.ts` commits library changes and related page records together in IndexedDB. `src/projectFile.ts` handles multi-page JSON and media deduplication.
- `src/Pages.tsx` and `src/ProjectLibrary.tsx` provide navigation. `src/Appearance.tsx` and `src/cardStyle.ts` control card colours and typography.
- `src/model.ts` defines the versioned card graph, layout helpers and workflow types.
- `src/schema.ts`, `src/legacy.ts`, `src/firstcut.ts` and `src/transcriber.ts` parse project data separately from UI and browser storage.
- `src/projects.ts` handles IndexedDB, media and downloads. `src/main.tsx` coordinates history, selection, views and input.
- `src/timeline.ts`, `src/groups.ts` and `src/nodes.ts` contain the event, membership and editorial logic.
- `src/capture.ts` handles pasted text, media attachments and excerpt sources. `src/media.ts` handles playback ranges. `src/newsroom.ts` creates the 17-card demo.
- `src/PdfReader.tsx` renders PDF pages and captures selected passages. `src/resize.ts` manages Canvas and Mind map dimensions.
- `src/mapView.ts` builds a temporary map of the selected cards. `src/collectionState.ts` keeps collection filtering and ordering separate from the board. `src/AssetPreview.tsx` prepares thumbnails as they approach the viewport.
- `src/Surface.tsx` handles pointer gestures, viewport culling and SVG connections. Cards, inspector, collections and the workflow panel have dedicated components.
- `src/workflow.ts` constructs and advances reviewable steps. `src/ResearchDock.tsx` provides the assistant. `src/researchContext.ts` prepares text from the selected sources. `src/conversation.ts` selects recent exchanges. `src/ai.ts` manages the active connection and requests.
- `server.mjs` and `src/personal.mjs` together run the optional local or hosted AI service. Keep both files with their original relative paths on the server.
- `tests/` covers migrations, native file exchange, layouts, approval steps and model response validation. Provider tests use mock responses.

The branch keeps the previous interface as `classic.html`. The original is also available on the [main branch](https://github.com/XsleuthX/BlankSpace/tree/main). Runtime dependency notices are in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
