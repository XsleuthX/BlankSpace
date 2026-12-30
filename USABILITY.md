# BlankSpace 2.3 · A newsroom field test

Open **+ → Newsroom demo**. The board follows a fictional night-shift story from the last train to a nearby shop. Everything on the board is a demonstration, including the interview, the animated eight-second video and the three-page field log. The separate audio file is a test signal. No accounts or AI requests are needed.

## 2.3 browser checks

I used the existing fictional Fieldwork page in desktop Chrome with an isolated API simulator.

| Action | Observed result |
| --- | --- |
| Shift-select the quote and claim, then drag the claim | Both moved 28 screen pixels left and 9 up. Right-click offered actions for two cards. The empty canvas menu offered creation and view commands. |
| Drag between two right-side ports and pull the line sideways | A curved connection appeared and followed the new bend. In Mind map a separate bend worked, and adding a cross-branch connection increased the wire count from five to six. |
| Add a second shot inside the original Scene | Total duration changed from 5 to 10 seconds. The right arrow moved the original wide shot to position two. **Other Options** expanded to reveal the Scene selector. |
| Inspect the video controls while zoomed out | The narrow seek track stayed visible. The volume popover stayed at screen scale and the down arrow changed its value from 100% to 99%. |
| Request a new board with a film frame, an image and PDF page 1 | All three previews appeared before sending. The simulated response produced six cards on a new page, including a linked source and an open question. The prior page remained available. |

The mock checked the request shape and UI flow. It cannot establish actual search quality, account permission, visual accuracy, browser access to the provider or cost. The 2.3 pass did not cover physical iPhones, the supplied movie file, or live paid requests. Device volume restrictions and the installed video codecs still apply. The checks below describe earlier builds.

## Results from the 2.2 walkthrough

I used a browser profile containing earlier BlankSpace boards, the fictional Newsroom demo and a 393 × 806 phone-sized Chrome frame. The map, source log and lookbook were created as separate pages during the test.

| Test | Observed result |
| --- | --- |
| Open an existing board | The previous demo and its locked group opened as a one-page project. Older saved boards appeared in the library. |
| Unlock **Opening sequence** and shrink its right edge past **Room tone** | The count changed from three to two. All three media cards retained their exact positions. Undo restored three, Redo restored two. Reload and project import both preserved two. |
| Style the opening note | A Lilac fill, custom text colour, Serif and 18 px italic type appeared on the card. Copying the selection to a new map preserved the style. |
| Apply Mint to a note and a task | Both changed colour. The note kept its italic style and the task stayed upright. One undo restored their separate colours. |
| Build a four-page project | Canvas, Mind map, Table and Mood board each reopened in the expected view after a reload. Only the selected note was copied to the new map. |
| Turn the project into a template | Created a folder and subfolder, saved the four-page template there and used it to create an episode. The copy could be renamed and reordered independently. |
| Export and reimport | The downloaded project JSON contained four pages and five distinct media attachments. After changing the note to Ink, I reopened the file as a new project. The saved Lilac styling returned, the video played and the PDF pages rendered. |
| Check a phone-sized screen | Measured the page controls, library, new-page form and style dialog. The font and colour controls fit. I applied a dark scheme and bold text and checked the resulting card again in the desktop layout. |

### Research assistant

In a separate browser test, an isolated test service checked the request bodies. I connected the Claude option using a synthetic value, submitted a question about the Story structure page and matched its cited source to *The night shift*. A short follow-up sent the preceding question and answer. **Memory off** with **No cards** sent neither history nor project context.

I turned the first reply into an editable note and undid it. **Use in workflow** opened an editable prompt. A reload kept all three replies and cleared the connection. The Tokyo interview project showed an empty thread, and reopening the first project restored its three exchanges. **Clear chat → Erase** removed the test messages.

Automated tests simulate the different provider formats, errors and account switching. They do not establish live model quality, browser CORS support or access for a specific API account. No test service or key is part of the published application.

### What to watch for

- Each page has independent content. Copying selected cards or duplicating a page gives you a separate version. To see the same edits across layouts, change views on one page.
- The folder tree and custom templates stay in this browser. Whole-project backups transfer all pages in one project. Keep a separate backup of any reusable template by creating and exporting a project from it.
- A hidden card remains in the project file. Review the whole project before sharing it.
- Large embedded recordings can use substantial memory during JSON export. This walkthrough used small fictional assets. It did not test physical iPhones, concurrent editing or live AI services.

## Results from the 2.1.2 walkthrough

These checks used the 17-card Newsroom demo in desktop Chrome. The video and clip share one source, so the asset counts below count cards, including excerpts.

| Task | Observed result |
| --- | --- |
| Lock **Opening sequence** and drag the platform recording | The frame and all three member rectangles stayed fixed. The video still played. Its resize control and the collection reorder handles were unavailable. Unlocking restored the resize control. A second drag moved the recording 15 screen pixels. Undo restored its position. |
| Find evidence in **Mind map** | **Linked cards** showed 9 of 17 cards. **Images** with Links off showed two image cards, including a Shot. With Links on, the related scene appeared. Zooming the PDF, moving to the next image, zooming it and choosing **Connections** all worked. Exit focus restored the filter. |
| Audit media in **Table** | **Assets** showed six cards. Adding a source credit to Field log carried over to its Mood board preview. Setting usage rights to **To check** survived a view change. The audio reference opened with playback controls. |
| Curate **Mood board** | **Visuals** showed five cards, excluding the audio reference. Hiding Field log left its Table row intact. Restore brought it back. Moving it after the wide shot changed the preview sequence. Keyboard reordering in Table left that gallery order in place. Canvas geometry was unchanged. |
| Play an excerpt | **Departure · 3 s** opened at 00:01 and stopped at 00:04 in the eight-second source. |
| Switch to a phone-sized layout | At 393 × 806 in a Chrome frame the saved filters returned. The PDF zoom and navigation buttons, table row controls and map image thumbnails fit the width. Image zoom and Connections worked. This was a layout and pointer check. Physical touch and iOS Safari still need device testing. |

A previously folded map branch could hide a file during filtering. In this build, media filters and Focus reveal matches regardless of folds. **All cards** and **Linked cards** keep the original branch state. Automated coverage also checks nested locks, individual lock preservation, hidden ancestors, multi-selection, malformed groups and filtered collection order.

### Where the views have limits

- In 2.2 the whole-project backup includes collection order and hidden items. Searches remain local. Edits to credits, captions or source links change the underlying card in all views.
- **Manual order** enables drag handles. Sorting by credit, title or another field determines the order until you return to Manual order. A locked card cannot be dragged. The automatic mind map places its branches for you.
- A clip gets its own preview and duration even when it shares a file with a source card. A missing attachment, a watch-page link or a script-only shot may have no playable preview. Use **All** to find a text-only card and attach the file. Remote PDF permissions and unsupported codecs can still block playback or page rendering.
- Group lock is a layout control. It does not secure private information or restrict access to the file. Read-only sharing and real-time multi-user sync are outside this build.

## What to try first

1. **Read and link.** Select the Field log title and press **F** to make it easier to read. Drag its bottom-right corner. Scroll inside the card or type **2** in the page field. Highlight a line about checking the sales peak and choose **Create quote**. Open the quote and use **Find source**. The original opens to the cited page. You can link this passage to a claim and record whether it supports or contradicts it.
2. **Review a cut.** Play the platform camera, then play **Departure · 3 s**. The second card uses the same file and stops at four seconds. Open a Clip and use **Use media from board** to try a different range without uploading another copy.
3. **Rough out the story.** Drag a dot or label across the timeline to change the visual order. A marker’s source time stays intact. To change timing by dragging, choose **Proportional** in the timeline editor and enable retiming. This changes the event, leaving the linked recording alone.
4. **Gather the sources.** Move the purple group slightly to the right until the note and checklist show plus signs. Release. Move the group again to carry the five cards together. Undo the move and the capture separately.
5. **Plan the pickup.** Open Scene 01 and choose **Add shot**. Enter the missing close-up and its duration. The scene totals the coverage and compares it with the five-second budget. The new card leaves space for the script below.

## Which card should I reach for?

| Card | Start with | Finish when you have more information | What the test showed |
| --- | --- | --- | --- |
| Note | A story angle or a pasted paragraph | Apply emphasis, lists or headings | Good for capturing an idea without naming it first. Markdown and notes stay editable. |
| Task | A few lines or a pasted checklist | Assign a producer, priority and deadline | Ticking a second item on the card moved progress from one of three to two of three. |
| Web link | The station timetable URL | Paste the relevant paragraph and fill in publisher and dates | The link editor keeps the source and its excerpt together. A URL supplies a suggested title and access date. Check the original for updates. |
| Reference | A location notebook or book title | Add the creator, page, citation details and notes | Useful for offline sources with no URL. The editor builds an attribution from the fields. |
| PDF | A file or a placeholder for a document | Enlarge the reader, select text, make a linked quote and copy a citation | Three pages rendered inside the board. Zooming to 150% left canvas zoom at 46%. A saved page-two quote reopened its source at page two. |
| Question | A missing interview detail | Assign an owner and record an answer | The answer and Answered status survived a reload. |
| Claim | One statement to verify | Attach supporting and contradicting sources, then record a decision | A quote and PDF could be attached with opposing roles. The reporter decides what each source establishes. |
| Quote | A sentence or one SRT cue | Fill in speaker, translation, recording or citation | A Chinese cue pasted with 1.2 and 3.8 second boundaries kept both times. A board recording could be attached later. |
| Clip | A desired moment or an existing recording | Adjust In and Out, text and translation | The video excerpt started at second one and stopped at second four. Useful for shortlisting without cutting the file. |
| Timeline | An event or the times from imported quotes | Add notes, dates or timecodes, links and cards | The Interview marker moved 167 screen pixels and kept its original timecode and position after reload. Neighbouring markers stayed put. |
| Group | A selection or an empty frame | Move or resize the frame onto more material | Contact at the frame edge changed three members to five. Collapse hid them together. Undo restored the original membership. |
| Image | A reference still | Add caption, credit and usage rights | The preview and metadata editor let the producer separate a visual reference from the rights decision. |
| Video | An uploaded take or a direct file link | Play it in place, mark a range, then create a clip or quote | The camera played on the canvas. Mute and seeking worked while the other cards remained in view. |
| Audio | Room tone or an interview | Listen, set a range and link a quote | The inline playhead advanced. Use the original recording when checking a sound bite. |
| Scene | A location, action and target length | Add shots and review their total time | A second five-second shot changed the total to ten seconds, five over target. |
| Shot | A framing idea or reference image | Add movement, lens, angle, duration and visual prompt | The new insert stayed attached to its scene and cleared the script below. |
| Story | One line of narration | Add its translation and review delivery time | The demo estimated seven seconds for 16 English words and five seconds for 17 Chinese characters. Confirm timing with a read-through. |

## Fit the workspace to the material

- **Capture first.** Use **+** to create any of the 17 cards, leave the fields blank and press **Done**. Double-click the title or select **Edit** to return. To add several of one kind, use **+** beside **Done**. For a blank group, clear the selection first.
- **Size precisely.** Select an unlocked card. Drag the corner or choose **Resize** and enter width and height. With the handle focused, press an arrow key for one pixel, or hold Shift for ten. Expand a collapsed frame before resizing. Group minimum size protects its members. Mind map sizes are independent of freeform positions.
- **Separate navigation from editing.** Drag a media title to move its card. Use its controls to play or read. With the Link tool active, choose two cards, then label the relationship. Return to Select to use the player or reader. Fit the selected card before selecting small text in an overview.
- **Keep a portable copy.** Export a BlankSpace project before moving between the hosted site, the downloaded HTML and localhost. Each browser origin has separate storage.

## Verification and limits

The earlier 2.1.1 browser pass used Chrome, the bundled demo files and a 393-pixel-wide layout for the mobile menu and late attachment path. All 17 types were created blank and their editors were inspected. Pointer, keyboard and numeric resizing were exercised on a PDF. Automated tests cover all 17 resize paths, map sizes, group boundaries and project import/export. The standalone build and the separate Pages bundle were both opened during testing.

This was a functional walkthrough with fictional material. It did not include a physical iPhone, a large newsroom archive, every video codec or a live paid AI call. Browser and host permissions affect remote media. For private or blocked sources, attach an authorised local copy. Image-only scans need OCR before passage selection works. PDF reading and quoting leave the source file unchanged. Document viewport controls are temporary. Save a citation or a quote to keep a durable page reference.

[Setup and workflows](README.md) · [GitHub Pages](PAGES.md) · [Optional AI service](AI.md)

