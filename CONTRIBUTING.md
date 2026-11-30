# Contributing to Sift

Thanks for taking the time to help. Sift is a small, local-first app maintained
by Sneg HQ, and the best contributions are focused: a clear bug report, a small
fix, or a feature that fits the existing calm, read-only design.

By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- **Bugs and small fixes** — open an issue or a PR directly.
- **New features or UI changes** — open an issue first so we can agree on the
  shape before you spend time on it. Sift deliberately stays small and quiet;
  not every good idea belongs in the inbox.
- **Security issues** — please do not open a public issue. Report them
  privately to [dev@sneg.dev](mailto:dev@sneg.dev) or through GitHub's
  [security advisory
  form](https://github.com/SnegOwo/Sift/security/advisories/new).

## Setup

Requirements:

- Node.js 20 or newer
- A GitHub token, or the `gh` CLI already authenticated
- Optional: the `opencode` CLI for agent handoffs
- Optional: a Linear personal API key for issue creation

```bash
git clone https://github.com/SnegOwo/Sift.git
cd Sift
npm install
cp .env.example .env
npm run dev
```

Open <http://localhost:8787>. `.env`, `.data/` and `node_modules/` are
gitignored — never commit them, and never paste a token into an issue, a
screenshot or a PR.

## Project layout

```text
server/     Express API, GitHub/Linear/OpenCode clients, settings, mapper
shared/     Types and the inbox merge/group/sort logic used on both sides
src/        React app: rail, lists, detail pane, Looker, dialogs, settings
docs/       Screenshots used by the README
public/     Static assets
scripts/    Windows startup helper
```

`shared/` runs in both the server and the browser, so keep it free of Node-only
imports. All GitHub access belongs in `server/`; the browser must never see a
token.

## Checks

Run these before opening a PR:

```bash
npm run typecheck
npm test
npm run build
```

The test suite covers inbox merging, grouping, filters, counters, notification
signals and the L-shape gesture detector.

## Style

- TypeScript everywhere, no `any` unless it is genuinely unavoidable.
- Match the surrounding code: name things the same way, keep helpers near their
  use, and prefer small functions over new abstractions.
- Keep the UI quiet. Reuse the existing primitives, spacing and theme tokens
  instead of adding one-off styles.
- Never add a write path to GitHub. Sift reads only; Linear issue creation is
  the single explicit write and it stays behind the confirmation dialog.
- Update the README when behaviour, configuration or shortcuts change.
- Keep commits focused and write messages in the imperative mood
  (`Fix unread dot for merged PRs`).

## Pull requests

1. Fork the repository and branch from `main`
   (`git switch -c fix/merged-unread-dot`).
2. Make the change, add or update tests where it makes sense, and run the
   checks above.
3. Describe what changed and why, and include a screenshot for UI work.
4. Link the issue it closes, if there is one.

Small PRs get reviewed faster. If a change touches the OpenCode handoff,
permissions or anything that sends data off the machine, call that out
explicitly in the description.

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](LICENSE).
