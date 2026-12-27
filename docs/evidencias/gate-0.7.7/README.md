# Gate 0.7.7 (macOS and Windows, 2026-12-27)

Commit `ba29ea0`; after it only docs and evidence change. Claude Code 2.1.358, Codex CLI 0.179.0, `agy` 1.6.4. Paths are sanitized (`/Users/<user>`, `<tmp>`). The sections below, by date, are the checks that led here.

Offline suite on macOS: 1776 tests, 1775 pass, 0 fail, 1 todo, in 12 shards.

| File | What it shows |
|---|---|
| `e2e-results-macos.json` | real E2E, 17/17, in parallel parts with `--only` and `--disable-all-claude-brain-hooks`. T15 is the second run |
| `e2e-results-macos-t15-run1.json` | first run of T15, which failed: the Codex brain wrote `adaptive: false` and a fixed model in its request, so the task had no `selection` to check. The bridge did what the request said. The second run, with no change, passed |
| `gemini-results-macos.json` | Gemini battery, 23/23, in parts (`gemini-4-neon-medium`, `.jpg` target; P-browser with `gemini-4-neon-high`). A first try stopped when the Gemini quota ran out (1 scenario had passed, 20 had not run to the end); it is not counted, and all of them ran again. G5 was inconclusive in its first run (part `gd`): a quota monitor had started `agy` on the real profile. It passed in part `g5-1`, together with a repeat of P-mcp, right after a query of that monitor |
| `quality-macos-a.json` to `quality-macos-f.json` | quality test, 100/100 in parts: a = Q1-Q5 (40/40), b = Q6, Q7, Q11, Q12 (28/28), c = Q13-Q15 (18/18), d = Q8 (8/8), e = Q9, the offline suite (3/3), f = Q10, hygiene on copies of 32 repositories (3/3) |
| `windows-0.7.7-ba29ea0.md` | Windows offline suite: 1721 tests, 1525 pass, 0 fail, 195 skipped, 1 todo |
| `gemini-results-windows-agy-1.6.4.json`, `p-schedule-win-agy-1.6.4.json` | Gemini battery on Windows, 35/35 on `agy` 1.6.4: 34 on `d07c9f3` and P-schedule on `5396e59` |
| `windows-0.7.7*.md` and the other `*-win-*` files | earlier Windows rounds: delayed hook, Codex 0.180.0 sandbox and partial suites |

Not run: real E2E and quality test on Windows, computer use on Codex 0.180.0, a managed Codex policy, `duo apply` with a real symbolic link on Windows.

## Gemini hook cutoff and `agy` 1.6.3 (macOS, 2026-12-23)

Offline suite on `545e694`: 1594 tests, 0 fail, in four parallel shards; after it only comments, docs and this battery changed. Paths are sanitized (`/Users/<user>`, `<tmp>`).

| File | What it shows |
|---|---|
| `gemini-results-macos-agy-1.6.3.json` | Gemini battery on `agy` 1.6.3, 23/23, in parts (`gemini-4-neon-medium`, `.jpg` target; P-browser with `gemini-4-neon-high`). G5 and P-schedule passed on a second run: another program was using the real `agy` profile, and the release notes had not been checked yet. Parts a to d ran on `0458e7a`, with a cutoff 5 s shorter; the hook failure cases, G4, G5 and P-schedule were repeated with the final one. Parts `d7` and `d60` delay the hook start on purpose (`--hook-start-delay`; test deadline T = 5 s, `agy` cutoff 25 s): with 7 s the hook still denied the write; with 60 s the bridge stopped the executor first. No file was written in either |
| `schedule-wait-macos-agy-1.6.3.json` | wait probe on `agy` 1.6.3: 30,044 ms, exit 0 |

The failure that led to the new cutoff is in [`../gate-0.7.6/windows-0.7.6.md`](../gate-0.7.6/windows-0.7.6.md). Windows confirmed the new cutoff on 2026-12-26 (`windows-0.7.7-d07c9f3.md`): with 7 s the hook denied, with 60 s the bridge stopped the executor in all three valid runs. Not measured: `agy` waiting for the full 35 s (the bridge stops it before that) and hooks inside the image subagent that never start. The Codex review covered only `0458e7a` (its quota ran out); a separate Claude reviewer read the later commits.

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

The Codex review of `d6ccf2f..d64908d` found no remaining problem.

Later the same day, Windows confirmed the fix on `d07c9f3` (`windows-0.7.7-d07c9f3.md`): without it, Codex 0.180.0 wrote outside and reached the network; with it, both were denied. Its offline suite had 2 failures in 1539 tests; the load during that run was not measured, but right after it the processor was at 79% to 100%. Repeated with the processor full, the escalation test passed 3 of 3 times and the four-executor test failed 3 of 3; with the processor almost free, the four-executor test passed 3 of 3. That test was then rewritten to wait for a meeting point instead of a time limit, and both passed in the full run on `ba29ea0`.

## `agy` 1.6.4 (macOS, 2026-12-26)

| File | What it shows |
|---|---|
| `gemini-results-macos-agy-1.6.4.json` | Gemini battery, 23/23 counting repeats, in parts (`gemini-4-neon-medium`, `.jpg` target; P-browser with `gemini-4-neon-high`). P-schedule and H-hook-garbage passed on the second run. G5 passed on the fifth: in the others something else was using the real `agy` profile (once `agy changelog` run by hand, then a quota monitor and other programs), and every launch logged there came from outside `duo`. Delayed hook: with 7 s it still denied the write; with 60 s the bridge stopped the executor first. No file was written in either |
| `schedule-wait-macos-agy-1.6.4.json` | wait probe: 30,860 ms, exit 0 |

Offline suite with 1.6.4 listed: 1594 tests, 1593 pass, 0 fail, 1 todo. On Windows it was verified the next day (see the table at the top).
