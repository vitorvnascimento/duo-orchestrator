# Gate 0.7.6 (macOS, 2026-12-22)

Claude Code 2.1.356, Codex CLI 0.179.0, `agy` 1.6.2. Paths are sanitized (`/Users/<user>`, `<tmp>`). The real E2E, the Gemini battery and Q1-Q8, Q10-Q15 ran on `d3abac6`; Q9 passed on `d523518`, which differs only in tests. File names inside the evidence may show 2026-12-23 (UTC).

| File | What it shows |
|---|---|
| `e2e-results-macos.json` | real E2E, 17/17. Scenarios ran in three parallel parts with `--only` and `--disable-all-claude-brain-hooks`; the file joins the three result lists |
| `gemini-results-macos.json` | Gemini battery, 23/23, in parts and without retests (`gemini-4-neon-medium`, `.jpg` target; P-browser with `gemini-4-neon-high`; G4 and G5 in a window with no other program using `agy`) |
| `quality-macos-a.json` to `quality-macos-f.json` | quality test, 100/100 in parts: a = Q1-Q5 (40/40), b = Q6, Q7, Q11, Q12 (28/28), c = Q13-Q15 (18/18), d = Q8 (8/8), e = Q9, the offline suite (3/3), f = Q10, hygiene (3/3) |
| `quality-macos-d.json` (Q10 entry) | not counted: that run pointed at an empty folder, so Q10 passed without reading any repository. A review after the release found it. Q10 now fails on an empty sample and was repeated on copies of the 31 repositories created by the quality test and the E2E: 66 tasks and 31 model catalogs read, no leak, and a confirmed exit for all 39 tasks that recorded an executor process (`quality-macos-f.json`). In earlier versions the surviving-process check looked only at a field that is cleared when the executor ends, so it proved nothing; it now requires the recorded exit |
| `quality-macos-e-timeout-1.json`, `quality-macos-e-timeout-2.json` | Q9 attempts 1 and 2, stopped by the 20-minute time guard before the suite ended. The Mac was heavily loaded (load average about 20 to 25). The guard was raised to 40 minutes; the pass criteria did not change |
| `quality-macos-e-fail-3.json`, `quality-macos-e-fail-4.json` | Q9 attempts 3 and 4. Attempt 3 had 1 failure; its name was not kept, so the cause is only assumed to be the same. Attempt 4 had 4 failures in process tests that gave `node` 130 to 300 ms to start and answer. Fixed in `ff67ccc` and `d523518`, which change tests only. With little CPU the old tests failed in 22 of 82 runs and the fixed ones in 0 of 40; seven bugs added on purpose to copies of the runner were all caught |
| `gemini-results-macos-agy-1.6.2.json` | earlier battery that verified `agy` 1.6.2, 23/23 in parts: P-schedule passed after the wait probe, G5 on a retry (another program had used the real `agy` profile) |
| `schedule-wait-macos-agy-1.6.2.json` | wait probe on `agy` 1.6.2: 30,134 ms, exit 0 |

To rule out a slowdown in the release, 20 of the slowest tests ran on 0.7.5 and 0.7.6 at the same time: 0.7.6 took about 5% longer in total.

Windows was not retested for this version. `agy` 1.6.2 stays refused there until the battery passes.
