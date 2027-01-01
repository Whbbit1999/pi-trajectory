# Trajectory

A trajectory view of a session's runs, modelled on DeepSeek Harness's Trajectory page: a timeline overview over a
turn-aware ledger of system prompts, user inputs, model requests, tool calls and subcalls, with a record inspector.

![Trajectory pane in Pi Roam](docs/hero.png)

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
- **Timeline**: three lanes (inputs and prompt changes, model responses, tools). Hover a span for its figures;
  click one to select its row; drag to select an interval that focuses the ledger (rows outside it dim); the wheel
  zooms, a right-button drag pans, a right-button click clears the interval, a double click resets the view.
- **Ledger**: one row per record, newest last; turns are marked on the left rail, assistant rows carry their request
  number, tool rows show `name{args} → result` and fold their subcalls. Click a row (or press Enter/Space) to open the
  inspector; **Load earlier entries** pages back through the conversation.
- **Inspector**: **Summary**, **Payload** (the record's model message or entry as stored), **Result** (a tool's full
  result text), **Schema** (the tool declaration in effect) and **Timing**, by kind. In a narrow pane it covers the
  ledger; close it with ×.

The pane reads the session's worker through its own remote, `wangmou.trajectory.read` (`steps`, `entry`, `tools`),
which needs Editor on the session (the session's own agent thing), like Session Info. It only reads.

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
