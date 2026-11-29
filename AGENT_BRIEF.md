You are building a small, local-first web app for one developer (GitHub: SnegOwo).
Think Capy AI's calm "everything that needs my attention" inbox — but for GitHub
PRs, issues, review requests and comments — with one crucial addition: every item
has a button that hands it to an OpenCode agent with full context.

Build it end to end in this directory. Don't just describe it.

You have the `gh` CLI authenticated as SnegOwo on this machine; `gh auth token`
can supply a token for local development. Never commit a token.

## Goal
A single-page app that shows a live, unified inbox of GitHub activity and lets the
user open an OpenCode session already primed about the selected PR/issue. No GitHub
website, no GitHub app.

## Data (GitHub)
Use the GitHub REST/GraphQL API through a personal token read from env (never
hardcoded). Support these groups, refreshed on a timer plus manual refresh:
- Needs your review: open PRs with review-requested:@me, or reviews where you're
  the reviewer and haven't responded
- Your work: open PRs authored by you, issues assigned to you
- Mentions & comments: issues/PRs where you were mentioned or commented
  (search supports commenter:@me and mentions:@me)
- Unread notifications via the notifications API, mapped to the items above
Include: repo, number, title, author, avatar, labels, status/check state, comment
count, updated time, unread dot, and a direct URL. Deduplicate items that appear
in more than one query.

## The OpenCode connection (the important part)
Use @opencode/client with Service.ensure() from @opencode/client/service so it
finds or starts the local background service.
- A settings page lets the user map a GitHub repo (owner/name) to a local folder
  path, because sessions need a working directory.
- "Ask OpenCode" on any item creates a session in that repo's folder and sends a
  prompt containing the item's title, number, URL, body, recent comments, and the
  intent the user picked. Intent shortcuts: Summarize, Review the diff, Draft a
  reply, Find the relevant code.
- Stream the agent's response into a right-hand panel using client.event.subscribe().
- Provide an "Open in OpenCode" link that opens the same session in the OpenCode
  web UI.
Handle a stopped/unreachable service gracefully with a clear "start OpenCode"
state rather than a silent failure.

## Visual direction — this is a hard requirement
It must feel crafted and calm, like Capy AI, not like a generic AI dashboard.
- Dark-first: warm charcoal background (#141416-ish), soft cream text, one amber
  accent (#E3B341-ish), plus restrained semantic colors for check/review states.
  Provide a light theme too.
- Typography: Inter or Geist for UI, JetBrains Mono for numbers, IDs and timestamps.
- Layout: three panes — left rail (sources, filters, counts), center list grouped
  by the buckets above, right pane for detail and the agent conversation. Collapse
  cleanly to two panes, then one column, on smaller screens.
- Cards: flat, 1px hairline borders, ~12px radius, generous padding, subtle hover
  lift. No heavy shadows, no neon gradients, no gradient text, no emoji confetti.
  Status is a small dot + label, not a colored blob.
- Motion: 120–180ms ease transitions, gentle list entry stagger. Nothing bouncy.
- Design empty states, loading skeletons, and error states with the same care as
  the happy path.
- Keyboard: j/k to move, Enter to open, a to ask the agent, / to search, r to
  refresh, Esc to close. Respect focus rings and reduced-motion.
If the result looks like a default Tailwind admin template, you have failed.

## Tech
Vite + React + TypeScript. A tiny Node/Express proxy for the GitHub token so the
browser never holds it (or a Vite dev proxy for local use). Keep dependencies
small. Put all secrets in .env with an .env.example committed.

## Constraints
- Single user, no login system, no database. Local-first.
- Read-only on GitHub in v1. "Draft a reply" produces text; it does not post.
- Don't invent a design system dependency — hand-rolled CSS or a minimal utility
  setup is fine.
- Include a README with a one-command start, required env vars, and how to map
  repo paths.
- Add a couple of small unit tests for the grouping/deduplication logic.

## Definition of done
The app runs with npm install && npm run dev, shows real GitHub data for the
configured token, and clicking "Ask OpenCode" on a PR produces a streamed agent
response in the right pane. Tell me what you built, what you skipped, and anything
you need from me.
