# Windows — suíte completa da 0.7.7, 27/12/2026 (ba29ea0)

**Resultado:** nenhuma falha. 1721 testes, 1525 pass, 0 fail, 195 skipped, 1 todo, 0 cancelled. As 8 partes terminaram com
exit 0, sem corte e sem repetição. **195 testes foram pulados neste PC** e não contam como prova (ver abaixo).

Clone por fast-forward de `2a1fe5a` para `ba29ea0`: só mudaram `CHANGELOG.md`, `package.json` e `package-lock.json`.
`npm ci --include=optional`, build e typecheck exit 0. `node dist/src/cli/main.js --version` diz **0.7.7**.

Versões: Claude Code 2.1.358, codex-cli 0.179.0 (não atualizado), agy 1.6.4, duo global 0.7.6 (não atualizado), node v24.22.1.

## Suíte

`node --test --test-concurrency=1 --test-shard=N/8 --test-reporter=tap "dist/tests/*.test.js"`, uma parte por vez, em segundo
plano, das 12:39 às 13:33. Saída completa salva neste PC. O build não foi refeito durante a suíte.

| Parte | tests | pass | fail | skipped | todo | cancelled | Tempo |
|---|---|---|---|---|---|---|---|
| 1/8 | 159 | 153 | 0 | 5 | 1 | 0 | 384 s |
| 2/8 | 82 | 75 | 0 | 7 | 0 | 0 | 45 s |
| 3/8 | 153 | 120 | 0 | 33 | 0 | 0 | 34 s |
| 4/8 | 391 | 377 | 0 | 14 | 0 | 0 | 10 s |
| 5/8 | 191 | 175 | 0 | 16 | 0 | 0 | 161 s |
| 6/8 | 442 | 357 | 0 | 85 | 0 | 0 | 1474 s |
| 7/8 | 177 | 159 | 0 | 18 | 0 | 0 | 118 s |
| 8/8 | 126 | 109 | 0 | 17 | 0 | 0 | 109 s |
| **Total** | **1721** | **1525** | **0** | **195** | **1** | **0** | 2335 s |

Outros programas do dono usavam a máquina, e nenhum foi fechado. Cada parte começou com a CPU abaixo de 65%. A CPU foi medida
cerca de duas vezes por minuto, incluindo as esperas entre as partes: média 63%, 25 de 87 amostras em 90% ou mais. Na parte 6,
média 52%, 2 de 40 amostras em 90% ou mais.

Os dois testes que tinham falhado no `d07c9f3` passaram: "escalada preserva task concorrente" em 12,7 s e "quatro executores
verificam patches próprios" em 23,2 s.

## Pulados

| Motivo na saída | Testes |
|---|---|
| nenhum motivo impresso | 124 |
| Windows sem permissão para criar symlinks | 59 |
| symlink indisponível (Windows sem admin/modo desenvolvedor) | 4 |
| symlink indisponível | 2 |
| modo de arquivo é POSIX | 2 |
| nomes inválidos no Windows | 1 |
| grupo de processos é POSIX | 1 |
| a hora de início do processo só é lida no macOS | 1 |
| SIGINT ignorado só existe no POSIX | 1 |
| **Total** | **195** |

A saída tem 199 marcas `# SKIP`: as outras 4 são grupos inteiros, que o Node não conta em `skipped`, também sem motivo
impresso: "encerramento de grupos POSIX", "computer use runtime with fake Codex", "buildProfile" e "sandbox real".

Os sem motivo não foram ligados um a um à causa. No código dos testes, as condições de `skip` sem texto são quase todas de
sistema (`process.platform === "win32"`, `!== "darwin"`, `IS_WINDOWS`), e uma é `!CAN_SYMLINK`.

O `todo` é "schema-valid report capture", marcado como pendente no próprio teste.

## Não provado aqui

- O que depende de link simbólico: 65 testes com esse motivo na saída. A configuração do Windows não foi mudada.
- A bateria do Gemini não foi repetida, como pedido: valem os 35 pass do agy 1.6.4 (34 no `d07c9f3`, `P-schedule` no `5396e59`).
- A 0.7.7 não foi instalada como duo global nem publicada.
