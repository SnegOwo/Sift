<div align="center">

<img src="public/logo.png" width="88" alt="Sift logo" />

# Sift

**A calm, local-first GitHub inbox with a direct handoff to OpenCode and Linear.**

Sift collects the GitHub work that actually needs you — review requests, your own
PRs, assigned issues, mentions and unread threads — then gives you a focused
reading pane, an optional project looker, and one-click agent or issue handoff.

[![License: MIT](https://img.shields.io/badge/license-MIT-3da639?style=flat-square)](LICENSE)
[![Node 20+](https://img.shields.io/badge/node-%E2%89%A520-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-61dafb?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![Local-first](https://img.shields.io/badge/local--first-yes-8b5cf6?style=flat-square)](#security--privacy)

[Quick start](#quick-start) · [Features](#features) · [Screenshots](#screenshots) · [Configuration](#configuration) · [Security](#security--privacy) · [Contributing](CONTRIBUTING.md)

</div>

![Sift inbox in light mode](docs/screenshots/inbox-light.png)

---

## Features

- **One inbox, deduplicated.** Review requests, authored PRs, assigned issues,
  mentions, comments and unread notifications collapse into one row per
  `repo#number`.
- **Colored notification signals.** A small red dot and label mark new comments,
  mentions and review requests; green marks unread approvals. The Inbox rail
  shows the same dot, and the label appears on the exact row.
- **Three calm panes.** Compact navigation, a reading list, and a detail pane
  with the description, checks, labels, linked activity and comments.
- **Merged pull requests.** A separate **Merged** view lists your authored merged
  PRs with the full description, comments, checks and review state, so history
  stays readable after a PR leaves the open inbox.
- **OpenCode handoff.** Start a session with a ready-made intent or your own
  question. The session gets the item context and the local checkout.
- **Looker.** Add individual PRs/issues, or load every open PR and issue from
  your mapped projects. Group, collapse, filter by type or recency, and unload
  everything when you are done.
- **Linear issue creation.** Turn the selected item — or a blank template — into
  a real issue in the **Dev** team, with labels, priority, state, project and
  assignee. Nothing is created until you press Create.
- **Contribution activity.** A GitHub-style contribution calendar in the rail
  and the full year in Settings.
- **Light and Ink themes.** The theme change reveals the new palette as a
  circular propagation from the toggle.
- **Backgrounds.** Upload an image or use the Capy Rose preset, with Bayer
  dithering, glass and tint controls. Off by default.

## Quick start

**Requirements**

- [Node.js](https://nodejs.org) 20 or newer
- A GitHub token, or the `gh` CLI already authenticated
- Optional: the `opencode` CLI for agent handoffs
- Optional: a Linear personal API key for issue creation

```bash
git clone https://github.com/SnegOwo/Sift.git
cd Sift
npm install
cp .env.example .env    # fill in the values you need
npm run dev
```

Open <http://localhost:8787>.

For a production build:

```bash
npm run build
npm start
```

## Screenshots

<table>
  <tr>
    <td width="50%" align="center">
      <strong>Looker</strong><br />
      <sub>Grouped by project, with PR and issue sections kept apart.</sub>
    </td>
    <td width="50%" align="center">
      <strong>Linear issue creation</strong><br />
      <sub>Template-filled, fully editable, created only on confirm.</sub>
    </td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/looker.png" alt="Looker grouped by project" /></td>
    <td><img src="docs/screenshots/linear-issue.png" alt="Linear issue dialog" /></td>
  </tr>
  <tr>
    <td align="center">
      <strong>Ink theme</strong><br />
      <sub>The same inbox after dark.</sub>
    </td>
    <td align="center">
      <strong>Merged pull requests</strong><br />
      <sub>History stays readable after a PR leaves the inbox.</sub>
    </td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/inbox-dark.png" alt="Ink inbox" /></td>
    <td><img src="docs/screenshots/merged.png" alt="Merged pull requests" /></td>
  </tr>
</table>

## Configuration

Settings live in `.env` for machine-local options and in `.data/settings.json`
for the app's own state. Neither is committed.

| Variable | Purpose |
| --- | --- |
| `GITHUB_TOKEN` | GitHub PAT with `repo` and `notifications`. If empty, Sift reads `gh auth token`. |
| `PORT` / `HOST` | Local port and bind address. Keep `HOST=127.0.0.1` unless you mean to expose it. |
| `PROJECTS_ROOT` | Root scanned by the folder mapper. Defaults to `C:\Projects`. |
| `OPENCODE_COMMAND` | Optional path or command name for the OpenCode CLI. |
| `OPENCODE_MODEL` | Optional model for new sessions, as `provider/model-id`. |
| `OPENCODE_AGENT` | Primary agent for Sift sessions. Defaults to `orchestrator`. |
| `LINEAR_API_KEY` | Optional Linear personal API key. Required only for issue creation. |

The token is read only by the Node process and is never sent to the browser.
`.env` is gitignored, as is `.data/`.

### Linear

Create a personal API key at <https://linear.app/settings/account/security>, then
set:

```dotenv
LINEAR_API_KEY=lin_api_...
```

Sift reads the teams available to that key, **excludes the YouTube team**, and
defaults to **DEV**. The Dev team's labels, workflow states, projects and members
are loaded on demand. The key stays server-side.

### Repository folders

Open **Settings → Repository folders**, add a mapping, or use **Map folders**.
The mapper scans `PROJECTS_ROOT` up to three levels deep, reads each checkout's
`git remote`, and prefers exact remote matches. Ambiguous cases can be delegated
to an OpenCode session; if that times out, Sift falls back to the best canonical
name match. Paths must be absolute and point at the checkout root containing
`.git`.

### Start on Windows sign-in

Settings → **Windows startup** creates a per-user Startup shortcut
(`…\Start Menu\Programs\Startup\Sift.vbs`). On sign-in it:

1. checks whether Sift is already running on the configured port;
2. starts the local production server hidden if needed;
3. opens `http://127.0.0.1:8787` in the default browser;
4. keeps watching and restarts the server within about 20 seconds if it goes
   down.

It uses `scripts/startup.mjs`, writes `.data/startup.log`, and records its PID in
`.data/startup.pid`. Turn the switch off to remove the shortcut and stop the
watcher; the currently running app is left open. Run `npm run build` once so
`dist/` exists before using it. This is Windows-only and never runs until you
enable it.

## Looker

The **Looker** source keeps work that is outside the inbox in a separate,
read-only reading list.

- Add one item with a GitHub URL or `owner/repo#number`.
- **Load all open PRs & issues** fetches open work from the projects already in
  the Looker, falling back to mapped repositories and then inbox repositories.
  It loads up to 800 items per project and warns when a project has more.
- **Unload all** clears bulk-loaded projects and individually added items after a
  two-step confirmation.
- Group by project, collapse projects and PR/issue sections, filter by
  **All / PRs / Issues**, or limit by **All time / 7 / 30 / 90 days**.
- Large sections show 20 rows first, with `20 of N` and **Show all**.
- Looker-only items stay out of the inbox counts and the Inbox list. An item that
  also belongs to the inbox still appears in both places.
- The `×` on a row removes an individually added item. Bulk rows are removed with
  **Unload all**.

The looker only reads. It never comments, reviews, merges, closes or marks
anything read.

## Merged pull requests

The **Merged** source keeps your own merged PRs readable after they leave the
open inbox. It queries `is:merged is:pr author:@me` (most recently updated first,
up to 100) and opens them in the normal detail pane with description, comments,
checks and review state.

- Merged rows carry a purple merge icon and a plain **Merged** label.
- Hover a merged row and press its `×` to **hide it locally**; the Merged header
  then shows **Show N hidden** to bring it back. Hidden IDs live in `localStorage`.
- Use the rail's **Changed** filter (last 7/30/90 days) to narrow merged PRs by
  their last update.
- Merged PRs are excluded from **Inbox**, **Unread**, review/work/mention counts,
  and the open-item auto-selection.
- They do not count as new notifications unless GitHub leaves an unread
  notification on them.
- Looker can still hold a merged PR if you add it explicitly.

## OpenCode handoff

Sift runs OpenCode sessions against the local checkout mapped to the selected
repository.

- Start with **Summarize**, **Review the diff**, **Draft a reply** or **Find the
  relevant code**.
- Or write your own question. Custom questions carry the item title, description,
  recent comments and local checkout context.
- The panel has a drag handle at its top edge. Drag to resize it; double-click the
  handle to return to the default height. The height is remembered in this
  browser.
- The session runs with the `orchestrator` agent and the configured model.
- The panel streams text over SSE and links to the same session in OpenCode's web
  UI.

### Permissions

Every Sift session carries explicit OpenCode rules:

| Action | Policy |
| --- | --- |
| Local shell commands (`git status`, `git diff`, `head`, builds, tests, etc.) | Allow without prompting |
| `gh pr create/merge/edit/close/comment/review`, `gh issue …`, `gh release` | Ask |
| `gh api` read-only `GET` calls (including `-q`/`--jq`) | Allow |
| `gh api` writes (`POST`/`PATCH`/`PUT`/`DELETE`, `-f`, `--input`, GraphQL mutations) | Ask |
| `git push` | Ask |
| File edits | Ask |
| `.env` reads, external directories, non-read-only subagents | Gated |

These are OpenCode rules, not just prompt text. Saved approvals never override a
configured deny. Existing sessions keep the rules they started with; start a new
handoff to pick up changes.

## Linear issues

The **New issue** action is available in the rail, the inbox header, and the
selected item's action row. Opening it from an item prefills the GitHub URL, body
and provenance.

- Templates: **Blank**, **Bug**, **Feature**, **Improvement**. A template fills a
  Markdown description and selects the matching labels.
- Fields: title, description, labels, priority, state, project and assignee.
- The team is always the non-YouTube **Dev** team. The server rejects any other
  team, including a direct API request for YouTube.
- Default state is **Todo** and the default assignee is you.
- The dialog uses a two-state flow: nothing is created until **Create issue**. On
  success it shows the issue identifier and a direct Linear link.

The app does not create issues automatically, from the agent or from GitHub
activity.

## Activity

The left rail shows the latest 20 weeks of GitHub contributions as GitHub-coloured
cubes. Settings shows the full year with month and weekday labels. Both come from
`viewer.contributionsCollection` in the same GraphQL API as the inbox.

## Background

Settings → **Background** adds a wallpaper behind the inbox.

- **Capy Rose** is the personal T3 preset: the saved dithered wallpaper,
  rose/blonde/ink palette, dark tint, glass surfaces, a 12px panel blur and a
  wallpaper-opacity control. It is included locally at
  `public/backgrounds/capy-rose.webp`.
- **Upload image** normalizes the image to 1600×900 and dithers it in the browser
  with an 8×8 Bayer matrix, brightness, cell size and palette controls.
- Effects include glass, panel blur, image blur, saturation, tint
  colour/opacity, position, dither cell size, strength, brightness and palette.
- Background settings and the processed image live in this browser's
  `localStorage`. The raw upload is normalized before storage. Nothing is written
  to GitHub, Linear or OpenCode.
- The default is **off** so the white inbox stays the primary look. Use **Capy
  Rose** or upload an image to turn it on.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `j` / `k` | Move down / up the visible list |
| `Enter` | Open the selected item |
| `a` | Ask OpenCode about the selected item |
| `n` | New Linear issue |
| `/` | Focus search |
| `r` | Refresh the inbox |
| `Esc` | Close the detail pane, clear search, or leave Settings |
| Right-drag an `L` | Close the detail pane |

Shortcuts are ignored while typing in an input, textarea or contenteditable
element.

## Security & privacy

- The Sift app itself never writes to GitHub. Every GitHub request is a `GET` or a
  GraphQL query; there are no comment, review, merge, label or push calls.
- Notifications are fetched with `all=false` and are never marked read. Opening
  Sift does not change your GitHub unread count.
- The GitHub and Linear tokens stay in the server process. The browser only sees
  inbox data, status objects and issue options.
- Cross-origin non-GET requests are rejected. The server binds to loopback by
  default.
- Linear issue creation is explicit and limited to non-YouTube teams.
- OpenCode local shell commands run with your user's authority. GitHub writes ask
  first, but approving one can modify GitHub. Treat the agent as a helper, not a
  hard sandbox.

## Architecture

```text
server/index.ts        Express app, API routes, Vite/production serving
server/github.ts       Token discovery, GraphQL searches, notifications, profiles, details
server/opencode.ts     Service discovery, sessions, prompts, permissions, SSE fan-out
server/linear.ts       Dev-team options and issue creation through the Linear GraphQL API
server/settings.ts     Repo mappings, refresh interval, looker state
server/looker.ts       Looker parsing, bulk project loading, hydration
server/mapper.ts       Local checkout scan and remote/name matching
shared/inbox.ts        Dedup/merge, grouping, sorting, filters, counters
shared/types.ts        Types shared by server and client
src/App.tsx            App state, filters, keyboard handling, theme, layout
src/components/*       Rail, lists, detail, Looker, Linear dialog, OpenCode panel, Settings
src/lib/gesture.ts     Right-drag L-shape detector for closing the detail pane
```

## Development

```bash
npm run dev        # Vite + Express with hot reload
npm run typecheck  # tsc for the client and the server
npm test           # Vitest
npm run build      # production bundle
npm start          # serve the production build
```

The test suite covers inbox merging, grouping, filters, counters, notification
signals and the L-shape detector. See [CONTRIBUTING.md](CONTRIBUTING.md) for the
full workflow and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for community
expectations.

## Known limits

- Looker bulk loading is capped at 800 open items per project. Larger projects
  show a warning and the most recent items.
- Linear creation is intentionally limited to the non-YouTube Dev team.
- GitHub search and REST rate limits apply, especially the search limit of 30
  requests per minute.
- The folder mapper waits up to 60 seconds for OpenCode, then falls back to a
  git-remote/name match.
- Backgrounds are browser-local (`localStorage`) and are not shared between
  browsers.
- Agent output is kept in memory while the page is open. Reopen the session in
  OpenCode for its full history.
- The three-pane layout is designed for desktop widths; smaller screens use a
  drawer and a full-screen detail view.

## License

[MIT](LICENSE) © 2026 SnegOwo
