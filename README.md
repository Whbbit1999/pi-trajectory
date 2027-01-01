# Trajectory

A trajectory view of a session's runs for [Pi Roam](https://github.com/Whbbit1999/pi-roam), modelled on DeepSeek
Harness's Trajectory page: a timeline overview over a turn-aware ledger of system prompts, user inputs, model requests,
tool calls and subcalls, with a record inspector.

![Trajectory pane in Pi Roam](docs/hero.png)

## Features

- **Timeline overview**: three lanes (inputs and prompt changes, model responses, tools) with colour-coded spans
  (blue user, violet assistant, amber tool, red errors). Hover for figures, click to select a row, drag to select an
  interval that focuses the ledger, wheel to zoom, right-drag to pan, right-click to clear, double-click to reset.
- **Duration toggle**: lay the timeline out by sequence (equal-width operations) or by recorded time (each row from its
  start for its duration).
- **Turn-aware ledger**: one row per record — SYSTEM, USER, ASSISTANT (with its request number), TOOL
  (`name{args} → result`), SUBTOOL, COMPACTED and CONTEXT — grouped into turns with a left rail and `T1`, `T2` labels.
- **Folding and search**: fold or unfold every turn, every assistant's tool calls and every tool's subcalls; the search
  box dims rows and spans that do not match.
- **Record inspector**: Summary, Payload, Result, Schema and Timing tabs by kind — tokens, cache, cost, stop reason,
  thinking, arguments, full tool result, the tool declaration in effect and output rate.
- **Live**: follows the session's Durable task graph, so a running agent's trajectory grows as it works; earlier
  entries load a page at a time.
- **Conversation picker**: switch between the main conversation and a subagent's.
- English and Simplified Chinese texts; follows Pi Roam's light and dark themes.

## Install

Requires Pi Roam 1.12 or later. From GitHub:

```sh
pi-roam plugin install git:github.com/Whbbit1999/pi-trajectory
```

Or add `git:github.com/Whbbit1999/pi-trajectory` on the Plugins page (**Add plugin**). An npm package
(`@whbbit1999/pi-trajectory`) is prepared but not published yet.

## Use it

Open a session, press **+** in its area and pick **Trajectory** (it opens beside the transcript). The pane shows one
conversation of the session; the picker at the right of its toolbar switches conversations (the main one or a
subagent's).

- **Toolbar**: **Duration** switches the timeline from equal-width sequence positions to recorded time; **Turns**,
  **Calls** and **Subcalls** fold or unfold every turn, every assistant's tool calls and every tool's subcalls;
  the search box dims rows and spans that do not match; **Refresh** loads again at once.
- **Timeline**: hover a span for its kind, preview, start time and duration; click one to select its row; drag to
  select an interval that focuses the ledger (rows outside it dim); the wheel zooms, a right-button drag pans, a
  right-button click clears the interval, a double click resets the view.
- **Ledger**: turns are marked on the left rail, assistant rows carry their request number, tool rows show
  `name{args} → result` and fold their subcalls. Click a row (or press Enter/Space) to open the inspector; **Load
  earlier entries** pages back through the conversation. A row selected from the timeline scrolls into view.
- **Inspector**: **Summary**, **Payload** (the record's model message or entry as stored), **Result** (a tool's full
  result text), **Schema** (the tool declaration in effect) and **Timing**, by kind. In a narrow pane it covers the
  ledger; close it with ×.

## Good to know

- The pane only reads: nothing in it changes the session.
- It reads the session's worker through its own remote, `wangmou.trajectory.read` (`steps`, `entry`, `tools`), and
  needs Editor on the session (its agent thing), like Session Info — the prompt and tool declarations it shows hold
  the agents' instructions and files read from where they work.
- Holding the pane starts the session's worker, as opening the session does, and keeps it running while the pane is
  open.
- The ledger keeps previews of texts (cut) in a page of steps; a record's whole entry is loaded only when its
  inspector opens.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```

`npm run test:page` runs the view in a page of a real browser: it needs Chrome or Chromium (`CHROMIUM_BIN` names one it
doesn't find by itself).

## License

[MIT](LICENSE) © Whbbit1999
