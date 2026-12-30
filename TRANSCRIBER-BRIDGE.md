# Proposed direct connection to Transcriber

This is a design for a future connector. The live page relay does not execute Transcriber commands.

## First use case

A producer opens Workflow and selects **Connect Transcriber**. A Transcriber window opens on its own origin. After sign-in, the producer chooses a shared project and a subset of clips or a transcript track. The consent screen lists the excerpt count, data being shared and receiving BlankSpace origin. Returning to the graph, the producer runs **Read excerpts → Select quotes → Build timeline → Draft Scene**. Each quote retains the source project, asset, cue IDs, language, source revision, speaker and in/out times. **Open source** seeks to the original clip in Transcriber.

Start with an in-browser bridge. Both windows must stay open for the first version. BlankSpace opens a dedicated connection page from a user click. Verify the exact origin, window identity and single-use random request state in both directions, transfer a MessageChannel and close it on disconnect or navigation. Authenticate and access data only inside Transcriber. No workspace passwords, invitation fragments, API keys, cookies, raw media or arbitrary provider endpoints cross that channel. Restrict messages to a versioned, validated action list. A shared BlankSpace page carries only the resulting cards. It never grants another editor the connection.

## Why this fits the current code

The Transcriber server checks the request origin and can require a workspace session. A project read also checks the project invitation and role. Project responses have a revision. The transcription subroute manages an editor lease with acquire, renew and release actions. The separate provider route takes audio data. A lease alone cannot start a job. The browser already knows which assets it can open. Keeping these duties inside Transcriber allows local media and cloud references to use the existing processing path.

## Execution contract

| Proposed action | Owner | Result |
| --- | --- | --- |
| Read selected excerpts | Transcriber | A minimal document projection suitable for BlankSpace's existing importTranscriber adapter |
| Refresh changed excerpts | Both | Match stable project, asset, track and cue IDs. Flag edited or removed source lines for review. Preserve layout and editorial notes. |
| Transcribe a range | Transcriber | Check edit permission, display provider and range for explicit approval, acquire lease, run current pipeline, save, release lease and return the new revision. |
| Create a story draft | Transcriber | Preview proposed story rows and source revision. Require editor approval. Save as a separate draft and return a link. |

Each request includes a version, request ID and expected source revision. Report queued, running, needs approval, completed, cancelled or failed. Reject unknown actions. Deduplicate paid actions by request ID and persist receipts in Transcriber before offering unattended retries. On an uncertain result, look up the receipt before charging again. On stale source data, show a diff. Never overwrite transcript edits with a stale snapshot.

## Rollout

First ship the read-only connection, refresh and source jump. Test expired invitations, wrong origins, switched accounts, revoke, deleted cues and duplicate clicks. Add approved transcription and draft creation only after those checks. For execution when both tabs are closed, move the job to an authenticated worker with durable storage and scoped grants. Local files still need an online device or a separately approved upload.

