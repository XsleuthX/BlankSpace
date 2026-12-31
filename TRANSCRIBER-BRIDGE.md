# Connect Transcriber to BlankSpace 2.7

## Refine an existing assembly

Use **Refine existing Story** in the Story Assembly dialog, or **Refine saved Story** after creating a draft. In Transcriber choose the editable project and a linked row range. One complete BlankSpace sequence from version 2.6 or later is the unit of revision. It must be contiguous with a single linked Interview card per row. Arbitrary hand-built Story rows, extra attachments, manually rewritten dialogue and detached clips are unsupported.

The selected recordings are required. Choose extra interviews on the same track to provide alternatives. Review the full subtitle transfer before sharing. A paid follow-up includes the current edit with clip boundaries, titles, editorial notes and dialogue plus up to four recent instructions in the draft session. Reopening a saved sequence reconstructs the current edit from Transcriber. Previous private prompts are not written into the project.

Each proposal is a complete ordered sequence. Check added, removed, retimed, moved and annotated clips and the total duration. Use **Refine this draft** for another pass and **Previous draft** to step back through up to five prior drafts. Closing the dialog discards the in-memory drafts. Review the original and replacement in Transcriber. **Approve & update Story** replaces only that block, retaining unchanged range identities and preserving surrounding rows. Use immediate Undo to restore it. If the underlying block, sources, shared revision or access changes, reselect and retry. Confirm changes in Story before retrying an uncertain save.

## Create a Story Assembly

1. Open one editable project in [Transcriber](https://transcriberv2.onrender.com/) and finish syncing any changes. Keep that tab open. In [BlankSpace](https://blankspace-studio.onrender.com/) in the same browser profile, choose **Workflow → Create Story Assembly** or type “Select the best soundbites from my interviews for a 90-second story” in the prompt bar.
2. Choose interviews in the Transcriber window. Select one to eight recordings from one project and one subtitle track (A or B). Use timed transcripts with valid, distinct cue IDs. Sending the selection shares the complete selected subtitle tracks with the BlankSpace dialog, including filenames and speaker labels. Other BlankSpace collaborators do not receive this draft.
3. Inspect the numbered transcripts. For example, ask “Open with recording 2 on the cost of charging. Contrast it with the engineer in recording 1. Keep the caveats.” Use your own OpenAI key and choose a model for this run. **Analyse with OpenAI** sends the brief, numbered transcript text, speaker labels and timing directly to the Responses API with store disabled. The app omits media, filenames, project IDs, board data and credentials from the prompt. Text may itself contain identifying information. Only use interviews cleared for this processing. Provider charges and data policies apply.
4. Check transcript wording, timecodes, surrounding dialogue, suggested notes, duration and coverage. Listen to the originals to assess delivery and context. The duration is a target. Reorder or remove clips, or revise the brief and run another paid analysis.
5. Choose **Review in Transcriber → Check original clips**. Check the destination and exact sequence. Only **Approve & create in Story** writes new rows. Existing rows are retained and one Undo immediately after insertion removes the batch. Shared project editors can see the saved rows. If a save is unconfirmed, inspect Story and sync status before retrying.

The connection keeps up to four pending selections per editor tab for one hour. Approval expires ten minutes after preview. Reselect and analyse again after a reload, changed source or shared revision. Access is checked again at approval. An expired or revoked invitation cannot retract text already sent.

A selection is limited to 18,000 cues, 8,000 characters per cue and 2.2 million serialized characters. Large inputs use consecutive batches of approximately 175 KB and a final sequencing pass over up to eight candidates per batch. A cut cannot span a batch boundary. The final shortlist must fit 300 KB. One draft can contain up to 36 clips of 60 consecutive cues each. Quotes, timing and native references come from the original transcript. There is no media upload or new transcription.

## Read an interview

1. Open the [Transcriber project](https://transcriberv2.onrender.com/) or your existing shared project link. Save any work before reloading a tab left open from an earlier release. Keep it open and let shared edits finish syncing.
2. In another tab of the **same browser profile**, open [BlankSpace](https://blankspace-studio.onrender.com/). Select **Import → Connect Transcriber**. Allow the selection window. Sign in on Transcriber if prompted.
3. Pick a project, recording and subtitle track. The picker lists open tabs only. Search by speaker or phrase, mark up to 100 cues and send the selection. Use **Refresh list** if you opened the project after the picker.
4. Review the text, times and proposed changes in BlankSpace. Uncheck unwanted lines. Optionally create a timeline. Apply the selection to the current page. Adding to a live page makes these copies available to its editors.
5. Double-click a quote and select **Open in Transcriber**. Confirm the recording to navigate to that cue. Some browsers keep the source tab in the background. Switch to that tab if needed. Playback still requires accessible media.
6. For corrections, commit the edit in Transcriber first. Use **Refresh linked quotes** on a quote in BlankSpace. Confirm the source and review the changes. Up to 100 distinct linked cues from this page and track are included per request, prioritising the selected quote. Use a quote outside the first batch to refresh a later cue.

## Use it in a workflow

On **Workflow**, choose the example **Import Transcriber, show only quotes in a table, export to First Cut**. Press **Build workflow** and use **Connect Transcriber** at the input step. Choose excerpts and approve them with **Use … in workflow**. The next steps operate on those quotes, even if the page already holds other material. Review the input before sending anything to a configured AI provider. First Cut export and the generic workflow export use files. For native Story rows, use the separate Story Assembly action. The standalone Connect button on an empty Workflow screen opens a direct import.

## Refresh rules and limits

- The source is identified by project, recording, track and cue ID. Repeating an import reuses matching quotes. A changed source offers a preview. Edited quote text, timecodes or speaker, duplicated cards, locks and older shared revisions block replacement. Titles, translations, notes, wires and layout stay in place. The original cue is stored in card metadata for comparison.
- Missing lines stay on the board. Replacing a transcript can change or reuse cue IDs. Verify the wording and timecode before accepting a change. A removed asset or inaccessible source requires reopening or relinking it. A local project's identity belongs to its browser copy. Reimporting a backup can create a new identity.
- The optional timeline follows a recording's timecodes. When refreshing, unchanged event details and times on a generated timeline follow their source. User edits to these fields are retained. A new timeline is created each time the option is requested.
- Each transfer covers one track. The picker skips invalid, empty or ambiguous cues. The limit is 8,000 characters per line and 100,000 per transfer. For entire projects, clips or story rows, use the existing JSON importer.
- Only approved excerpts, timing, speaker, project and recording names, track, revision and source IDs cross to BlankSpace. The connection grants no project access to other BlankSpace editors. Revocation stops future reads. It cannot remove copies already transferred. Avoid sensitive excerpts on link-shared pages.
- The quote picker performs on-demand reads and navigation. It does not start provider jobs, automatically watch projects, send media, or write changes to Transcriber. Close the selection window to cancel.

## Implementation and testing

The picker runs on Transcriber's origin. Its editor tabs answer discovery, preview and navigation through a same-origin BroadcastChannel. Transcriber checks workspace access and shared invitations before a read and again at send time. The picker rechecks the selection for edits and uses a MessageChannel with an exact opener, origin, protocol and single-use nonce. The original login and invitation remain inside Transcriber. The live-room relay has no access to the connection.

Run npm test and npm run build:pages. For local integration QA, serve docs on http://127.0.0.1:3410 and run the built Transcriber server on http://127.0.0.1:3411 with matching APP_ORIGIN. Use the default fictional interview and a test shared project. Check duplicate imports, source correction, access revocation during preview, workflow scope, and undo. Other deployments need a reviewed pair of allowed origins in both apps.

