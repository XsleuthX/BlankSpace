# Connect Transcriber to BlankSpace 2.5

## Read an interview

1. Open the [Transcriber project](https://transcriberv2.onrender.com/) or your existing shared project link. Save any work before reloading a tab left open from an earlier release. Keep it open and let shared edits finish syncing.
2. In another tab of the **same browser profile**, open [BlankSpace](https://blankspace-studio.onrender.com/). Select **Import → Connect Transcriber**. Allow the selection window. Sign in on Transcriber if prompted.
3. Pick a project, recording and subtitle track. The picker lists open tabs only. Search by speaker or phrase, mark up to 100 cues and send the selection. Use **Refresh list** if you opened the project after the picker.
4. Review the text, times and proposed changes in BlankSpace. Uncheck unwanted lines. Optionally create a timeline. Apply the selection to the current page. Adding to a live page makes these copies available to its editors.
5. Double-click a quote and select **Open in Transcriber**. Confirm the recording to navigate to that cue. Some browsers keep the source tab in the background. Switch to that tab if needed. Playback still requires accessible media.
6. For corrections, commit the edit in Transcriber first. Use **Refresh linked quotes** on a quote in BlankSpace. Confirm the source and review the changes. Up to 100 distinct linked cues from this page and track are included per request, prioritising the selected quote. Use a quote outside the first batch to refresh a later cue.

## Use it in a workflow

On **Workflow**, choose the example **Import Transcriber, show only quotes in a table, export to First Cut**. Press **Build workflow** and use **Connect Transcriber** at the input step. Choose excerpts and approve them with **Use … in workflow**. The next steps operate on those quotes, even if the page already holds other material. Review the input before sending anything to a configured AI provider. First Cut export and Transcriber story write-back still use files. The standalone Connect button on an empty Workflow screen opens a direct import.

## Refresh rules and limits

- The source is identified by project, recording, track and cue ID. Repeating an import reuses matching quotes. A changed source offers a preview. Edited quote text, timecodes or speaker, duplicated cards, locks and older shared revisions block replacement. Titles, translations, notes, wires and layout stay in place. The original cue is stored in card metadata for comparison.
- Missing lines stay on the board. Replacing a transcript can change or reuse cue IDs. Verify the wording and timecode before accepting a change. A removed asset or inaccessible source requires reopening or relinking it. A local project's identity belongs to its browser copy. Reimporting a backup can create a new identity.
- The optional timeline follows a recording's timecodes. When refreshing, unchanged event details and times on a generated timeline follow their source. User edits to these fields are retained. A new timeline is created each time the option is requested.
- Each transfer covers one track. The picker skips invalid, empty or ambiguous cues. The limit is 8,000 characters per line and 100,000 per transfer. For entire projects, clips or story rows, use the existing JSON importer.
- Only approved excerpts, timing, speaker, project and recording names, track, revision and source IDs cross to BlankSpace. The connection grants no project access to other BlankSpace editors. Revocation stops future reads. It cannot remove copies already transferred. Avoid sensitive excerpts on link-shared pages.
- The connector performs on-demand reads and navigation. It does not start provider jobs, automatically watch projects, send media, or write changes to Transcriber. Close the selection window to cancel.

## Implementation and testing

The picker runs on Transcriber's origin. Its editor tabs answer discovery, preview and navigation through a same-origin BroadcastChannel. Transcriber checks workspace access and shared invitations before a read and again at send time. The picker rechecks the selection for edits and uses a MessageChannel with an exact opener, origin, protocol and single-use nonce. The original login and invitation remain inside Transcriber. The live-room relay has no access to the connection.

Run npm test and npm run build:pages. For local integration QA, serve docs on http://127.0.0.1:3410 and run the built Transcriber server on http://127.0.0.1:3411 with matching APP_ORIGIN. Use the default fictional interview and a test shared project. Check duplicate imports, source correction, access revocation during preview, workflow scope, and undo. Other deployments need a reviewed pair of allowed origins in both apps.

