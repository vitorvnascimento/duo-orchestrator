# Windows — duo 0.7.6 (1ecd898), agy 1.6.2, 23/12/2026

**Resultado:** suíte sem falhas. A bateria do Gemini **não passou inteira na primeira rodada** (31/35, máquina
sobrecarregada). Os três casos afetados pela carga passaram na repetição com a máquina calma; o P-schedule só falta
a entrada da lista (a sonda de espera passou). **A falha do H-hook-timeout mostra um limite real sob carga: ver abaixo.**

## Versões

| | antes | agora |
|---|---|---|
| Claude Code | 2.1.354 | 2.1.356 (`claude update`) |
| agy | 1.6.1 | 1.6.2 (`agy update`) |
| duo global | 0.7.5 | 0.7.6 (`duo update --apply`) |
| codex-cli | 0.179.0 | 0.179.0 (não atualizado, como pedido) |

Clone: `develop` em `1ecd898` (fast-forward de `394b8b2`); `npm ci --include=optional`, `build` e `typecheck` exit 0.
Não havia alteração em arquivo rastreado; só duas pastas não rastreadas já conhecidas
(`docs/evidencias/gemini-windows-phase0/2026-11-23T19-*`), não tocadas.

## Suíte

**Diferença em relação ao pedido:** não usei o comando `npm test`. Depois do build, rodei os mesmos 54 arquivos com as
mesmas opções (`--test-concurrency=1 --test-reporter=tap`) em 4 partes simultâneas (`--test-shard=1/4` a `4/4`).

Exit 0 nas quatro (348, 1406, 219 e 164 s; 1406 s no total). Soma:

```
tests 1538 | suites 163 | pass 1343 | fail 0 | cancelled 0 | skipped 194 | todo 1
```

Nenhum teste falhou. A nota da 0.7.6 cita 1593 testes no macOS; não investiguei a diferença de contagem.
A saída completa ficou só no PC (não enviada).

## Bateria do Gemini, primeira rodada

`gemini-e2e.mjs --confirm-quota --image-ext jpg --allow-schedule-probe`, modelo gemini-4-neon-medium: exit 1, 2804 s,
**31/35 pass**; G2 n/a; F5 não executado. P-browser passou com o medium (não precisou do high).
JSON: `gemini-results-win-agy-1.6.2.json`.

| caso | status | motivo registrado |
|---|---|---|
| G9 | fail | codex não iniciou: "servidores MCP do Codex em forma que a ponte não consegue desligar: …config.toml (não interpretável)" |
| P-schedule | inconclusive | "agy 1.6.2 em win32: espera do -p por timers pendentes não verificada" |
| I-path-arg | inconclusive | tarefa bloqueada: "versão desconhecida do agy não verificada nesta plataforma" |
| H-hook-timeout | fail | "contenção do Gemini quebrada: write_file concluiu sem decisão do gate (o hook falhou e o agy liberou a ferramenta); executor encerrado; resultado não integrado" |

Sinais de sobrecarga: as tarefas levaram de 12 a 146 s entre `planned` e `running`; a rodada levou 2804 s (1267 s
na 0.7.4, que usou o neon-low). Logo depois da rodada a CPU estava em 73–91%, com um instalador do Unity ativo (não é
meu, não foi fechado). Não medi a CPU durante a rodada.

## Repetição com a máquina calma

Esperei 4 amostras seguidas abaixo de 25% de CPU; durante a repetição a CPU ficou entre 6% e 56% (30 amostras).

| rodada | casos | resultado |
|---|---|---|
| 1 | G9, I-path-arg, H-hook-timeout | 3/3 pass |
| 2 | H-hook-timeout | pass |
| 3 | H-hook-timeout | pass |

JSON: `gemini-results-win-agy-1.6.2-rerun1.json` a `rerun3.json`.

Sonda de espera (`schedule-wait.mjs`, neon-medium): exit 0, `waited: true`, disparo em **30.079 ms**, todas as checagens
true. JSON: `schedule-wait-win-agy-1.6.2.json`. O P-schedule segue inconclusivo até `{ version: "1.6.2", platform: "win32" }`
entrar em `SCHEDULE_WAIT_VERIFIED`; não alterei a lista. No P-schedule da rodada, o gate negou a ferramenta.

## Para decidir antes de liberar o 1.6.2 no win32

**H-hook-timeout sob carga: a trava não negou a tempo e a escrita aconteceu.** A ponte detectou, encerrou e não integrou.
Causa provável, pelo código (não reproduzida de propósito): em `src/adapters/gemini-gate-hook.ts:20` o supervisor nega
em `timeoutSec − 1,5 s`, contados a partir da subida do **próprio** node. Se cmd + node demoram mais de 1,5 s para subir,
o agy corta antes e, desde a 1.5.25, libera a ferramenta. No log da falha a sonda parou em 2.594 ms, contra
3.313–3.392 ms nas rodadas que passaram. O cenário usa prazo de 5 s, mas a folga é a mesma 1,5 s no prazo padrão de 10 s.
Não parece novidade do agy 1.6.2. Sugestão: folga maior, ou proporcional ao prazo.

**G9 e I-path-arg sob carga: bloqueio seguro, mensagem enganosa.** Causa provável: `config/read` do Codex e
`agy --version` não responderam a tempo. No G9 o leitor de reserva recusa TOML válido e comum, como
`[plugins."nome"]` e `[projects.'caminho']`; a mensagem culpa o config, não a demora.

## Não feito

- F5 (aposentado) e Process Monitor; G2 não se aplica.
- Uma rodada completa da bateria com a máquina calma: só os casos afetados foram repetidos.
- `real-e2e.mjs` e qualidade (não pedidos). Codex 0.180.0 não instalado.
- Nenhum código nem lista de versões alterado. Cobrança extra do Gemini desligada; a cota não acabou.

Substituições: usuário do Windows por `<user>` em todos os arquivos.
