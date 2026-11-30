<p align="center">
  <img src="docs/media/sift-loop-840.gif" width="840" alt="Sift — a chrome star turning over a dark field" />
</p>

<p align="center">
  <a href="docs/media/sift-trailer.mp4"><strong>Watch the 58-second trailer</strong></a>
  &nbsp;·&nbsp;
  <a href="docs/media/sift-loop.mp4">10-second loop</a>
</p>

<p align="center"><sub>Product film · music: “stand”, free-for-profit j-pop type beat.</sub></p>

<h1 align="center">A calmer GitHub.</h1>

<p align="center">
  <strong>Five streams in. One quiet inbox out.</strong><br />
  A local-first, read-only GitHub inbox with a direct handoff to OpenCode.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3da639?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A520-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node 20+" />
  <img src="https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React-61dafb?style=flat-square&logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/Windows-10%2F11-0078d4?style=flat-square&logo=windows&logoColor=white" alt="Windows 10/11" />
  <img src="https://img.shields.io/badge/local--first-yes-8b5cf6?style=flat-square" alt="Local-first" />
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-2ea44f?style=flat-square" alt="PRs welcome" /></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#security--privacy">Security</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/inbox-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/inbox-light.png" />
    <img src="docs/screenshots/inbox-light.png" width="900" alt="Sift inbox" />
  </picture>
</p>

<p align="center"><sub>Light and Ink. The screenshot follows the theme of your GitHub.</sub></p>

Sift turns review requests, your pull requests, issues, mentions and unread
threads into one deduplicated row per `repo#number`. It reads GitHub, never
writes to it, and keeps the context one click away from an OpenCode session.

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="docs/screenshots/looker.png" width="100%" alt="Looker" />
      <sub><strong>Looker.</strong> Park outside work on its own shelf.</sub>
    </td>
    <td width="33%" valign="top">
      <img src="docs/screenshots/linear-issue.png" width="100%" alt="Create a Linear issue" />
      <sub><strong>Linear.</strong> A real issue, only when you confirm.</sub>
    </td>
    <td width="33%" valign="top">
      <img src="docs/screenshots/merged.png" width="100%" alt="Merged pull requests" />
      <sub><strong>Merged.</strong> History that outlives the inbox.</sub>
    </td>
  </tr>
</table>

## Why Sift

| What GitHub gives you | What Sift gives you |
| --- | --- |
| Five tabs, three notification types, two apps | One deduplicated inbox, one row per `repo#number` |
| Context scattered across pages | Description, checks, labels and comments in a single pane |
| Copy-paste into an agent by hand | One click to OpenCode, with the local checkout attached |

## Quick start

```bash
git clone https://github.com/SnegOwo/Sift.git
cd Sift
npm install
cp .env.example .env    # fill in the values you need
npm run dev
```

Open <http://localhost:8787>.

<details>
<summary>Requirements and production build</summary>

<br />

- [Node.js](https://nodejs.org) 20 or newer
- A GitHub token with `repo` and `notifications`, or the `gh` CLI already authenticated
- Optional: the `opencode` CLI for agent handoffs
- Optional: a Linear personal API key for issue creation

```bash
npm run build
npm start
```

Settings live in `.env` for machine-local options and in `.data/settings.json`
for the app's own state. Neither is committed.

</details>

## What it does

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/icons/inbox.svg" width="36" alt="" />
      <h3>One inbox</h3>
      <p>Review requests, your PRs, issues, mentions, comments and unread threads collapse into one row per item.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/icons/handoff.svg" width="36" alt="" />
      <h3>OpenCode handoff</h3>
      <p>Summarize, review the diff, draft a reply or find the code. The session starts with the item and the local checkout.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/icons/looker.svg" width="36" alt="" />
      <h3>Looker</h3>
      <p>A separate, read-only shelf for outside work. Bulk-load open PRs and issues from your mapped projects, then unload them all at once.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/icons/linear.svg" width="36" alt="" />
      <h3>Linear issues</h3>
      <p>Turn an item into a real Dev-team issue with templates, labels, priority, state, project and assignee. Nothing is created until you confirm.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/icons/merged.svg" width="36" alt="" />
      <h3>Merged history</h3>
      <p>Merged PRs stay readable with their description, comments, checks and review state — even after they leave the inbox.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/icons/theme.svg" width="36" alt="" />
      <h3>Yours to style</h3>
      <p>Light and Ink themes with a circular reveal, plus a dithered wallpaper engine. Quiet by default.</p>
    </td>
  </tr>
</table>

The sharp edges live in the details below.

<details>
<summary><strong>Looker</strong> — a parking lot for work that is not in your inbox</summary>

<br />

- Add one item with a GitHub URL or `owner/repo#number`.
- **Load all open PRs & issues** fetches open work from projects already in the
  Looker, falling back to mapped repositories and then inbox repositories. Up to
  800 items per project, with a warning when a project has more.
- **Unload all** clears bulk-loaded projects and individually added items after a
  two-step confirmation.
- Group by project, collapse projects and PR/issue sections, filter by
  **All / PRs / Issues**, or limit by **All time / 7 / 30 / 90 days**.
- Large sections show 20 rows first, with `20 of N` and **Show all**.
- Looker-only items stay out of the inbox counts and list. An item that also
  belongs to the inbox appears in both places.
- The `×` on a row removes an individually added item.

The Looker only reads. It never comments, reviews, merges, closes or marks
anything read.

</details>

<details>
<summary><strong>OpenCode handoff</strong> — the session already knows the context</summary>

<br />

- Intents: **Summarize**, **Review the diff**, **Draft a reply**, **Find the
  relevant code** — or ask your own question.
- Custom questions carry the item title, description, recent comments and local
  checkout.
- The panel resizes by dragging its top edge; double-click to reset. The height
  is remembered in your browser.
- Responses stream over SSE, and the panel links to the same session in
  OpenCode's web UI.
- Sessions run with the `orchestrator` agent and your configured model.

Every session carries explicit OpenCode rules:

| Action | Policy |
| --- | --- |
| Local shell commands (`git status`, `git diff`, `head`, builds, tests) | Allow without prompting |
| `gh pr create/merge/edit/close/comment/review`, `gh issue …`, `gh release` | Ask |
| `gh api` read-only `GET` calls (including `-q`/`--jq`) | Allow |
| `gh api` writes (`POST`/`PATCH`/`PUT`/`DELETE`, `-f`, `--input`, mutations) | Ask |
| `git push` | Ask |
| File edits | Ask |
| `.env` reads, external directories, non-read-only subagents | Gated |

These are OpenCode rules, not prompt text. Saved approvals never override a
configured deny. Existing sessions keep the rules they started with; start a new
handoff to pick up changes.

</details>

<details>
<summary><strong>Linear</strong> — explicit, confirmed, server-side</summary>

<br />

- **New issue** lives in the rail, the inbox header and the selected item's
  action row. Opening it from an item prefills the GitHub URL, body and
  provenance.
- Templates: **Blank**, **Bug**, **Feature**, **Improvement** — each fills a
  Markdown description and selects matching labels.
- Fields: title, description, labels, priority, state, project and assignee.
- The team is always the non-YouTube **Dev** team. The server rejects any other
  team, including a direct API request.
- Default state is **Todo**, and the default assignee is you.
- Nothing is created until you press **Create issue**.

</details>

<details>
<summary><strong>Merged pull requests</strong> — history that outlives the inbox</summary>

<br />

The **Merged** source queries `is:merged is:pr author:@me`, most recently
updated first, up to 100 items.

- Merged rows carry a purple merge icon and a plain **Merged** label.
- Hover a row and press `×` to hide it locally; the header then offers **Show N
  hidden**. Hidden IDs live in `localStorage`.
- The rail's **Changed** filter narrows merged PRs by last update.
- Merged PRs are excluded from inbox, unread, review/work/mention counts and
  auto-selection.
- They still count as new if GitHub leaves an unread notification on them.
- The Looker can hold one if you add it explicitly.

</details>

<details>
<summary><strong>Themes and backgrounds</strong> — quiet by default</summary>

<br />

- **Light** and **Ink** themes, with the palette revealed as a circular
  propagation from the toggle.
- **Capy Rose** is the personal preset: a saved dithered wallpaper with a
  rose/blonde/ink palette, dark tint, glass surfaces and a 12px panel blur.
- **Upload image** normalizes to 1600×900 and dithers in the browser with an 8×8
  Bayer matrix, brightness, cell size and palette controls.
- Effects: glass, panel blur, image blur, saturation, tint, position, dither
  strength, brightness and palette.
- Backgrounds are browser-local (`localStorage`). Nothing is written to GitHub,
  Linear or OpenCode.
- Default is **off**, so the white inbox stays the primary look.

</details>

## Architecture

<p align="center">
  <img src="docs/media/architecture.svg" width="960" alt="Sift architecture: GitHub is read through the local Sift server, the browser never sees tokens, OpenCode receives the checkout, and Linear writes only after confirmation." />
</p>

Sift runs as one local Node process. The React UI talks to it over localhost; the
server owns the GitHub and Linear credentials, deduplicates the inbox and opens
OpenCode sessions against the mapped checkout. GitHub is read-only. Linear is
written only after an explicit confirmation.

<details>
<summary>Source layout</summary>

<br />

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

</details>

## Configuration

| Variable | Purpose |
| --- | --- |
| `GITHUB_TOKEN` | GitHub PAT with `repo` and `notifications`. If empty, Sift reads `gh auth token`. |
| `PORT` / `HOST` | Local port and bind address. Keep `HOST=127.0.0.1` unless you mean to expose it. |
| `PROJECTS_ROOT` | Root scanned by the folder mapper. Defaults to `C:\Projects`. |
| `OPENCODE_COMMAND` | Optional path or command name for the OpenCode CLI. |
| `OPENCODE_MODEL` | Optional model for new sessions, as `provider/model-id`. |
| `OPENCODE_AGENT` | Primary agent for Sift sessions. Defaults to `orchestrator`. |
| `LINEAR_API_KEY` | Optional Linear personal API key. Required only for issue creation. |

<details>
<summary>Linear setup</summary>

<br />

Create a personal API key at <https://linear.app/settings/account/security>, then:

```dotenv
LINEAR_API_KEY=lin_api_...
```

Sift reads the teams available to that key, **excludes the YouTube team**, and
defaults to **DEV**. Labels, workflow states, projects and members load on
demand. The key stays server-side.

</details>

<details>
<summary>Repository folders</summary>

<br />

Open **Settings → Repository folders** and add a mapping, or use **Map folders**.
The mapper scans `PROJECTS_ROOT` up to three levels deep, reads each checkout's
`git remote`, and prefers exact remote matches. Ambiguous cases can be delegated
to an OpenCode session; if that times out, Sift falls back to the best canonical
name match. Paths must be absolute and point at the checkout root containing
`.git`.

</details>

<details>
<summary>Start on Windows sign-in</summary>

<br />

Settings → **Windows startup** creates a per-user Startup shortcut
(`…\Start Menu\Programs\Startup\Sift.vbs`). On sign-in it:

1. checks whether Sift is already running on the configured port;
2. starts the local production server hidden if needed;
3. opens `http://127.0.0.1:8787` in the default browser;
4. restarts the server within about 20 seconds if it goes down.

It uses `scripts/startup.mjs`, writes `.data/startup.log` and records its PID in
`.data/startup.pid`. Turn the switch off to remove the shortcut and stop the
watcher; the running app is left open. Run `npm run build` once so `dist/`
exists. Windows-only, and never runs until you enable it.

</details>

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| <kbd>j</kbd> / <kbd>k</kbd> | Move down / up the visible list |
| <kbd>Enter</kbd> | Open the selected item |
| <kbd>a</kbd> | Ask OpenCode about the selected item |
| <kbd>n</kbd> | New Linear issue |
| <kbd>/</kbd> | Focus search |
| <kbd>r</kbd> | Refresh the inbox |
| <kbd>Esc</kbd> | Close the detail pane, clear search, or leave Settings |
| Right-drag an <kbd>L</kbd> | Close the detail pane |

Shortcuts are ignored while typing in an input, textarea or contenteditable
element.

## Security & privacy

- **Read-only by design.** Every GitHub request is a `GET` or a GraphQL query.
  There are no comment, review, merge, label or push calls.
- **Your unread count stays put.** Notifications are fetched with `all=false` and
  never marked read.
- **Tokens never reach the browser.** GitHub and Linear credentials stay in the
  Node process.
- **Loopback first.** Cross-origin non-GET requests are rejected, and the server
  binds to `127.0.0.1` by default.
- **Linear writes are explicit** and limited to non-YouTube teams.
- **The agent is a helper, not a sandbox.** OpenCode shell commands run with your
  user's authority; GitHub writes ask first, but approving one can modify GitHub.

## Development

```bash
npm run dev        # Vite + Express with hot reload
npm run typecheck  # tsc for the client and the server
npm test           # Vitest
npm run build      # production bundle
npm start          # serve the production build
```

The test suite covers inbox merging, grouping, filters, counters, notification
signals and the L-shape detector.

<details>
<summary>Known limits</summary>

<br />

- Looker bulk loading is capped at 800 open items per project.
- Linear creation is limited to the non-YouTube Dev team.
- GitHub search and REST rate limits apply — search allows 30 requests per minute.
- The folder mapper waits up to 60 seconds for OpenCode, then falls back to a
  git-remote/name match.
- Backgrounds are browser-local and not shared between browsers.
- Agent output lives in memory while the page is open; reopen the session in
  OpenCode for its full history.
- The three-pane layout targets desktop widths; smaller screens use a drawer and
  a full-screen detail view.

</details>

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for
the dev workflow and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for community
expectations. Security issues go to
[dev@sneg.dev](mailto:dev@sneg.dev).

## License

[MIT](LICENSE) © 2026 SnegOwo

<p align="center"><sub>Built for one developer's attention span. Yours might like it too.</sub></p>
