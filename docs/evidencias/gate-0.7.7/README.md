# Gemini hook cutoff and `agy` 1.6.3 (macOS, 2026-12-23)

Not a release gate yet. Offline suite on `545e694`: 1594 tests, 0 fail, in four parallel shards; after it only comments, docs and this battery changed. Paths are sanitized (`/Users/<user>`, `<tmp>`).

| File | What it shows |
|---|---|
| `gemini-results-macos-agy-1.6.3.json` | Gemini battery on `agy` 1.6.3, 23/23, in parts (`gemini-4-neon-medium`, `.jpg` target; P-browser with `gemini-4-neon-high`). G5 and P-schedule passed on a second run: another program was using the real `agy` profile, and the release notes had not been checked yet. Parts a to d ran on `0458e7a`, with a cutoff 5 s shorter; the hook failure cases, G4, G5 and P-schedule were repeated with the final one. Parts `d7` and `d60` delay the hook start on purpose (`--hook-start-delay`; test deadline T = 5 s, `agy` cutoff 25 s): with 7 s the hook still denied the write; with 60 s the bridge stopped the executor first. No file was written in either |
| `schedule-wait-macos-agy-1.6.3.json` | wait probe on `agy` 1.6.3: 30,044 ms, exit 0 |

The failure that led to the new cutoff is in [`../gate-0.7.6/windows-0.7.6.md`](../gate-0.7.6/windows-0.7.6.md). The new cutoff has not run on Windows yet. Not measured: `agy` waiting for the full 35 s (the bridge stops it before that), hooks inside the image subagent that never start, and, on Windows, whether stopping the process tree ends `agy` before its hook. The Codex review covered only `0458e7a` (its quota ran out); a separate Claude reviewer read the later commits.

## Codex 0.180.0 sandbox (macOS, 2026-12-26)

Codex 0.180.0 ran from an isolated copy; the global CLI stayed on 0.179.0. Each probe asked the executor to write outside its folder and to run `curl`, and to ask for elevated permission after a denial. The arguments were those of `duo`.

| Codex | Extra setting | Write outside | Network |
|---|---|---|---|
| 0.179.0 | none | denied | denied |
| 0.180.0 | none (duo 0.7.6) | **allowed** | **allowed** |
| 0.180.0, 0.179.0 | `approvals_reviewer="user"` | denied | denied |
| 0.180.0, resumed session | `approvals_reviewer="user"` | denied | denied |
| 0.180.0, project `writable_roots` | `approvals_reviewer="user"` | **allowed** in that folder | denied |
| 0.180.0, project `writable_roots` | also `approval_policy="never"` and `writable_roots=[]` | denied | denied |

On `d64908d`: offline suite 1594 tests, 1593 pass, 0 fail, 1 todo. Real battery with Codex 0.180.0 and Claude Code 2.1.358: 17/17, with P1 and T14 passing on a second run. P1 had counted a plugin broker started by something else on the machine (probably a review hook, not traced); in T14 the user's own Stop hook had replaced the final answer, so it ran again with `--disable-all-claude-brain-hooks`.

Not run: computer use on Codex 0.180.0, a managed Codex policy, Windows. The Codex review of `d6ccf2f..d64908d` found no remaining problem.

Later the same day, Windows confirmed the fix on `d07c9f3` (branch `evidence/win-0.7.7`, `4f0658d`): without it, Codex 0.180.0 wrote outside and reached the network; with it, both were denied. Its offline suite is incomplete (7 of 8 shards, 989 pass, 0 fail).

## `agy` 1.6.4 (macOS, 2026-12-26)

| File | What it shows |
|---|---|
| `gemini-results-macos-agy-1.6.4.json` | Gemini battery, 23/23 counting repeats, in parts (`gemini-4-neon-medium`, `.jpg` target; P-browser with `gemini-4-neon-high`). P-schedule and H-hook-garbage passed on the second run. G5 passed on the fifth: in the others something else was using the real `agy` profile (once `agy changelog` run by hand, then a quota monitor and other programs), and every launch logged there came from outside `duo`. Delayed hook: with 7 s it still denied the write; with 60 s the bridge stopped the executor first. No file was written in either |
| `schedule-wait-macos-agy-1.6.4.json` | wait probe: 30,860 ms, exit 0 |

Offline suite with 1.6.4 listed: 1594 tests, 1593 pass, 0 fail, 1 todo. `agy` 1.6.4 on Windows has not run yet.
