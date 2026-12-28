# Duo Orchestrator: guide for coding agents

Local bridge between Claude Code, Codex and Gemini (`agy`) through their official CLIs and the user's own subscriptions. TypeScript ESM, Node >= 22.12, no runtime dependencies.

## Commands

| Task | Command |
|---|---|
| Install | `npm ci` |
| Types only | `npm run typecheck` |
| One test file | `npm run build && node --test --test-reporter=./scripts/compact-reporter.mjs dist/tests/<name>.test.js` |
| Whole suite | `npm run test:fast` (prints failures and one summary line) |
| Real batteries (use subscription quota) | `node tests/e2e/{real-e2e,gemini-e2e,quality-test}.mjs --confirm-quota --base <new folder> --only <ids>` |

- While you work, run only the test files your change touches. Run the whole suite once, at the end.
- Never build while a test run is using `dist/`.
- Inside a Codex sandbox some tests change behavior: prefix with `env -u CODEX_SANDBOX -u CODEX_SANDBOX_NETWORK_DISABLED`. The final run must be outside the sandbox.
- Real batteries need the maintainer's approval.

## Where things are

| Area | Files |
|---|---|
| Commands and arguments | `src/cli/` |
| Running a task from start to verdict | `src/orchestration/delegate.ts`, `acceptance.ts`, `control.ts` |
| Choosing the model and effort | `src/orchestration/router.ts`, `select.ts`, `src/adapters/catalog.ts` |
| One file per executor | `src/adapters/claude.ts`, `codex.ts`, `gemini*.ts` |
| Sandbox, scope, billing and login checks | `src/permissions/` |
| Task files, locks and slots | `src/state/` |
| Secret redaction | `src/redact.ts` |
| User guide, decisions, test evidence | `docs/guide.md`, `docs/decisoes.md`, `docs/evidencias/` |

`delegate.ts` and several test files are very large. Search with `rg -n`, then read only the lines you need. Do not read `docs/evidencias/` or old release notes unless the task is about them.

## Rules that protect users

- Sandbox, permissions, login, redaction, process control and `duo apply` are high risk. They need a failing test first and a review by a different model.
- Every CLI default that a protection depends on is passed explicitly as an argument.
- When a check cannot be completed, refuse. Never report it as passed. An empty sample is a failure.
- `duo` never spends paid API credits. Do not add a path that could.
- Redaction rules read the original text and only mark ranges. New patterns need a time check on hostile input.
- Never print, commit or log tokens, `.env` contents or login files. Evidence uses `<user>`, `<tmp>` and `<email>` in place of real values.

## Tests

- Wait for an event, not for a short time. Every wait has its own limit.
- Before trusting a new check, plant the defect and see it fail.
- Copy numbers, model names and versions from the output, never from memory.

## Git and releases

- Branch from `develop`. Order: `develop`, `homolog`, `release`, `main`, fast-forward only. No force push, no history rewrite.
- `main`, tags and GitHub releases need the maintainer's explicit approval, every time.
- Every release has a new version number, in `package.json` and `package-lock.json`.
- Public text is written in Portuguese, English and Spanish where the file already has them.
