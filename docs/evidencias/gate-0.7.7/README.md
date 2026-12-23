# Gemini hook cutoff and `agy` 1.6.3 (macOS, 2026-12-23)

Not a release gate yet. Paths are sanitized (`/Users/<user>`, `<tmp>`).

| File | What it shows |
|---|---|
| `gemini-results-macos-agy-1.6.3.json` | Gemini battery on `agy` 1.6.3, 23/23, in parts (`gemini-4-neon-medium`, `.jpg` target; P-browser with `gemini-4-neon-high`). G5 and P-schedule passed on a second run: another program was using the real `agy` profile, and the release notes had not been checked yet. The hook failure cases were repeated with the final cutoff. Parts `s7` and `s60` delay the hook start on purpose (test deadline T = 5 s, `agy` cutoff 25 s): with 7 s the hook still denied the write; with 60 s the bridge stopped the executor first. No file was written in either |
| `schedule-wait-macos-agy-1.6.3.json` | wait probe on `agy` 1.6.3: 30,044 ms, exit 0 |

The failure that led to the new cutoff is in [`../gate-0.7.6/windows-0.7.6.md`](../gate-0.7.6/windows-0.7.6.md). The new cutoff has not run on Windows yet.
