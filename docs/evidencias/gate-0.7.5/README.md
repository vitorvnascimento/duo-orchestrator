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

Windows was not retested for 0.7.5; its last gate is `docs/evidencias/gate-0.7.4/`.
