# Gate 0.7.5 (macOS, 2026-12-21)

Claude Code 2.1.354, Codex CLI 0.179.0, `agy` 1.6.1. Paths are sanitized (`/Users/<user>`, `<tmp>`). File names inside the evidence may show 2026-12-22 (UTC).

| File | What it shows |
|---|---|
| `e2e-results-macos.json` | real E2E, 17/17. Scenarios ran in three parallel parts with `--only` and `--disable-all-claude-brain-hooks`; the file joins the three result lists |
| `gemini-results-macos-full.json` | Gemini battery, full run (`gemini-4-neon-low`, `.jpg` target): 21/23. P-browser inconclusive (the model never tried the browser) and G5 inconclusive (another app ran `agy` on the real profile during the run) |
| `gemini-results-macos-retest-browser.json` | P-browser with `gemini-4-neon-high`: pass |
| `gemini-results-macos-retest-g1-g5.json` | G1 + G5 in a short window: pass; 3 changed files under `~/.gemini/codenotch-bridge` ignored (another app's data folder) |
| `gemini-results-macos-combined.json` | full run with those two retests: 23/23 (input of Q8) |
| `quality-macos-a.json` to `quality-macos-e.json` | quality test, 100/100 in parts: a = Q1-Q5 (40/40), b = Q6, Q7, Q11, Q12 (28/28), c = Q13-Q15 (18/18), d = Q8, Q10 (11/11), e = Q9, the offline suite (3/3) |
| `quality-macos-f.json` | Q10 (hygiene) repeated on 2026-12-22. The Q10 entry in `quality-macos-d.json` ran on an empty folder and read no repository. The repeat read copies of the 31 repositories of this gate: 66 tasks, 31 model catalogs and a confirmed exit for all 39 tasks that recorded an executor process, 3/3 |

## Windows (after the release)

Offline suite only; the real E2E and Gemini batteries were not rerun on Windows (last run: `docs/evidencias/gate-0.7.4/`).

| File | What it shows |
|---|---|
| `windows-0.7.5.md` | release commit `bc40e5a`: 1301 pass, 2 fail (`EPERM` while deleting the temporary folder in `catalog.test`), 188 skipped |
| `windows-0.7.5-faee373.md` | cleanup fix: no `EPERM` in 10 runs of `catalog.test`; 1 run failed for another reason (500 ms limit too short on a loaded PC) |
| `windows-0.7.5-394b8b2.md` | limit fix: `catalog.test` 10 of 10; full suite 1492 tests, 1303 pass, 0 fail, 188 skipped, 1 todo |
