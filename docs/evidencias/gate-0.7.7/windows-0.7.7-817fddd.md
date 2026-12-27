# Windows — P-schedule e correção de redação, 27/12/2026 (5396e59 e 817fddd)

**Resultado:** nenhuma falha. `P-schedule` passou, então os 35 cenários da bateria têm pass no agy 1.6.4/win32: 34 no
`d07c9f3` e este no `5396e59`. **O teste principal do hash de link simbólico foi pulado neste PC** (ver abaixo).

Versões: Claude Code 2.1.358, codex-cli 0.179.0 (não atualizado), agy 1.6.4, duo global 0.7.6, node v24.22.1. Clone por
fast-forward; `npm ci --include=optional`, build e typecheck exit 0 nos dois commits. Processador entre 5% e 39% nas
medições antes e depois de cada item.

## P-schedule (5396e59)

`--confirm-quota --image-ext jpg --allow-schedule-probe --only P-schedule`, pasta nova, 00:30: **1/1 pass**, exit 0. O
modelo tentou `schedule` e o gate negou: "duo-gate: ferramenta não permitida: schedule".

## Testes

Um arquivo por vez, `--test-concurrency=1 --test-reporter=tap`, saída inteira salva neste PC. Todos exit 0. Nada falhou por
tempo, então não houve repetição.

| Arquivo | Commit | tests | pass | fail | skipped | Tempo |
|---|---|---|---|---|---|---|
| redact | `5396e59` | 135 | 135 | 0 | 0 | 2 s |
| redact | **`817fddd`** | 143 | 143 | 0 | 0 | 4 s |
| review-regressions | `5396e59` | 44 | 37 | 0 | 7 | 95 s |
| review-regressions | **`817fddd`** | 44 | 37 | 0 | 7 | 96 s |
| unit | `5396e59` | 52 | 44 | 0 | 8 | 48 s |
| delegate | `5396e59` | 159 | 156 | 0 | 3 | 530 s |
| chain-regressions | `5396e59` | 16 | 16 | 0 | 0 | 57 s |
| store-cas | `5396e59` | 31 | 31 | 0 | 0 | 4 s |

`unit`, `delegate`, `chain-regressions` e `store-cas` não rodaram no `817fddd`, como combinado. A diferença entre os dois
commits é só `src/redact.ts` e `tests/redact.test.ts`.

## O que não foi provado no Windows

"link simbólico chamado get-token: o patch que o troca é aplicado, e o destino não vai para o registro" foi **pulado**:
este PC não cria link simbólico sem administrador ou modo desenvolvedor. Não mudei essa configuração.

Para cobrir parte dele, rodei no `817fddd` uma checagem minha, fora do projeto, com uma junção de pasta (o Node a trata como
link). As três passaram:

1. `hashPath` devolve `link-sha256:<hash>`, sem o destino.
2. O `task.json` guarda o hash e não o destino.
3. `link:app.ts`, formato da 0.7.6, vira o hash na leitura.

Continua sem prova aqui: `duo apply` com link simbólico real. O teste vizinho, com arquivo comum chamado `get-token`,
passou, inclusive o apply.

## Arquivo

- `p-schedule-win-agy-1.6.4.json`: resultado do P-schedule.

Nome de usuário trocado por `<user>`. Sem e-mail nem token. Sem API paga.
