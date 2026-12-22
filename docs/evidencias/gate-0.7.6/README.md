# Gate 0.7.6 (partial)

`agy` 1.6.2 on macOS, 2026-12-22: 23 of 23 scenarios of the Gemini battery passed, run in parts.

- Runs `a`, `b` and `c`: all scenarios except `P-browser` and `G5`, with a `.jpg` image target. `P-schedule` was inconclusive until the wait probe ran on this version.
- Run `d`: `P-browser` with `gemini-4-neon-high`.
- Run `g5`: `G5` inconclusive, because another program used the real `agy` profile during the run.
- Run `sch`: `P-schedule` passed after the wait probe (30,134 ms, exit 0).
- Run `g5-1`: `G5` passed.

Real end-to-end delegations and the quality test have not been run for 0.7.6.
