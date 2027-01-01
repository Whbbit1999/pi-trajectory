## [0.1.0]

### Added

- The **Trajectory** side pane of a session view (`wangmou.trajectory.pane`), beside the transcript: a timeline
  overview over a turn-aware ledger, with a record inspector.
- The session worker read `wangmou.trajectory.read`: a page of a conversation's entries summarized as steps, one whole
  entry, and the tool declarations in effect (replayed from the system messages).
- Timeline overview: three lanes (inputs, model responses, tools), colour-coded spans, turn boundaries, hover
  tooltip, click to select, drag to select an interval that focuses the ledger, wheel zoom, right-drag pan,
  right-click clear and double-click reset; equal-width sequence and recorded-time layouts.
- Turn-aware ledger: SYSTEM, USER, ASSISTANT (request numbers), TOOL (`name{args} → result`), SUBTOOL, COMPACTED and
  CONTEXT rows, turn rails and labels, folded turns, calls and subcalls as summary rows, search dimming, loading
  earlier entries, and scrolling a selected row into view.
- Record inspector: Summary, Payload, Result, Schema and Timing tabs by kind; covers the ledger in a narrow pane.
- Live refresh on Durable's task graph, a Refresh button and a conversation picker (main conversation or a subagent's).
- English and Simplified Chinese texts; light and dark themes through Pi Roam's semantic tokens.
