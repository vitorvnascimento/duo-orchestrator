# Windows — correção do prazo do teste (394b8b2), 21–22/12/2026

Clone em `develop` = `394b8b2` (fast-forward de `faee373`), `npm run build` exit 0.
Nenhum programa ou sessão foi fechado; a máquina seguiu com as outras sessões abertas.

## `node --test --test-reporter=tap dist/tests/catalog.test.js`, 10 vezes, uma de cada vez

| # | exit | tempo | pass | fail |
|---|------|-------|------|------|
| 1 | 0 | 23 s | 18 | 0 |
| 2 | 0 | 24 s | 18 | 0 |
| 3 | 0 | 24 s | 18 | 0 |
| 4 | 0 | 23 s | 18 | 0 |
| 5 | 0 | 23 s | 18 | 0 |
| 6 | 0 | 23 s | 18 | 0 |
| 7 | 0 | 23 s | 18 | 0 |
| 8 | 0 | 23 s | 18 | 0 |
| 9 | 0 | 22 s | 18 | 0 |
| 10 | 0 | 23 s | 18 | 0 |

10 de 10. Nenhum `EPERM`, nenhum `assert.ok(pid > 0)`.

## `npm test` inteiro, uma vez

exit 0, 1683 s (28 min).

```
1..541
# tests 1492
# suites 158
# pass 1303
# fail 0
# cancelled 0
# skipped 188
# todo 1
```

Nenhuma linha `not ok`. Nenhum erro a transcrever.
