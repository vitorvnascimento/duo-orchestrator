# Gate 0.7.4 (macOS and Windows, 2026-12-20)

Claude Code 2.1.353, Codex CLI 0.179.0, `agy` 1.6.1, TypeScript 7.1.2. Paths are sanitized (`/Users/<user>`, `C:\Users\<user>`, `<tmp>`).

| File | What it shows |
|---|---|
| `e2e-results-macos.json` | real E2E, full run with `--disable-all-claude-brain-hooks`: 17/17 |
| `gemini-results-macos-full.json` | Gemini battery, full run (`gemini-4-neon-low`, `.jpg` target): 22/23. G5 inconclusive: a `.db-shm` in the real `~/.gemini` vanished while the battery was reading the profile (another app runs `agy` there) |
| `gemini-results-macos-retest-g1-g5.json` | G1 + G5 retest: pass. Two earlier retests failed only on `~/.gemini/codenotch-bridge/conversation_summaries.db*`, the data folder of Codenotch's own language_server (`--app_data_dir codenotch-bridge`); G5 now ignores files beneath that folder while it stays a folder (the duo's `agy` runs in a private HOME and would write to `antigravity-cli`). In this passing retest nothing there was ignored. A later sanity rerun was inconclusive because Codenotch's quota monitor ran `agy -p /usage` on the real profile |
| `gemini-results-macos-combined.json` | full run with G5 replaced by the retest: 23/23 (input of the quality test) |
| `quality-macos.json` | quality test: 97/100. Only Q9 (offline suite) lost its 3 points: it hit the 1200 s limit while another full `npm test` ran on the same machine |
| `quality-macos-q9-rerun.json` | Q9 alone: 3/3, `npm test` 1544/1545 (0 fail, 1 todo). Quality: 100/100 across the two runs |
| `neon-delegate-macos.json` | the reported bug, real run: Gemini (`gemini-4-neon-low`, native) with `scope.allowedPaths: ["neon/"]` for a folder that did not exist; `succeeded`, files `neon/nota.md` and `neon/ola.txt`, applied with `duo apply` |

Windows (commit 8befadc): `windows-0.7.4.md`, `gemini-results-win-agy-1.6.1.json` (35/35, F5 retired and not run) and `neon-delegate-win.txt` (same new-folder case: `succeeded`, applied). Offline suite on Windows: 1490 tests, 1303 pass, 0 fail, 186 skipped. The two commits after 8befadc change one verification line (image evidence only from authorized paths) and the G5 check of the battery script; both are covered by the macOS offline suite.

The offline test "quatro executores verificam patches próprios no mesmo run com deriva externa" depends on timing and failed under heavy machine load (load average near 30) on this code and on the 0.7.3 code alike; it passed in the Q9 run.
