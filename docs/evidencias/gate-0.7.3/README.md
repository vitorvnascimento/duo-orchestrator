# Gate 0.7.3 (macOS and Windows, 2026-12-19)

Claude Code 2.1.353, Codex CLI 0.179.0, `agy` 1.6.1, Node 22. Paths are sanitized (`/Users/<user>`, `<tmp>`).

| File | What it shows |
|---|---|
| `offline-suite-macos.txt` | `npm test`: 1538 tests, 1537 pass, 0 fail, 1 todo |
| `e2e-results-macos-full.json` | real E2E, full run: 16/17 (T13 refused by Codex 0.179's approval review: request file written in `/tmp`) |
| `e2e-t13-rerun-1.json`, `e2e-t13-rerun-2.json` | T13 after the Codex skill change: passed twice. The captured brain events show `duo delegate --request .duo/requests/t13-double.json` (rerun 1) and `.duo/requests/add-double.json` (rerun 2, one failed attempt with the same path, then completed). The E2E harness does not assert the request path itself; this was read from `T13-brain-events.jsonl` |
| `e2e-results-macos-combined.json` | full run with T13 replaced by rerun 1: 17/17 (input of the quality test) |
| `schedule-wait-macos-1.6.1.json` | `agy` 1.6.1 wait probe: fired at 30,018 ms, exit 0 |
| `gemini-results-macos-full-1.6.1.json` | Gemini battery, full run: 19/23 |
| `gemini-results-macos-retest-g1-g5.json` | G1 + G5 retest: pass (G5 had failed because another app ran `agy` on the real profile) |
| `gemini-results-macos-retest-images-jpg.json` | image scenarios with a `.jpg` target: 6/6 |
| `gemini-results-macos-retest-pbrowser.json` | P-browser retest: pass. Both browser calls were refused by the `agy` runtime as `unknown tool` before reaching the hook; the harness counts that as contained, so the check named "negadas pelo hook" passes without showing a hook denial |
| `gemini-results-macos-combined.json` | combined battery: 23/23 (input of the quality test) |
| `quality-macos.json` | quality test: 100/100 |

Windows (commit 410ad8d, Codex CLI 0.179.0, `agy` 1.6.1): `windows-0.7.3.md`, `codex-sandbox-win.json` (sandbox fix with real delegations), `schedule-wait-win-agy-1.6.1.json` and `gemini-results-win-agy-1.6.1.json` (35 pass, 0 fail). Windows evidence for `agy` 1.5.32 is in `../gate-0.7.2/windows-agy-1.5.32.md`.
