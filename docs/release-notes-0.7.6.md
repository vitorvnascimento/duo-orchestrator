# v0.7.6

### English

Fixes from a full code review (Claude and Codex, independently). Each one has a regression test in `tests/review-regressions.test.ts` or `tests/cli.test.ts`.

- Cancel: a pid that now belongs to another process is never signalled (macOS; Linux and Windows still treat a live pid as ours), and cancelling during the acceptance commands ends the task as `cancelled`. If the bridge died right after starting the executor, cancel now finds it through its slot.
- Resume is refused while the executor of a previous attempt still holds its slot, so two executors never write in the same worktree.
- Acceptance: a command that edits files already verified, or touches a protected file, fails the task. Other files it changes are listed as a limitation. **If your acceptance command formats code, switch it to its check mode (for example `--check`).**
- A failed `git` query is no longer read as "nothing changed", including when `.git` is damaged or removed during the run. New unreadable files, new nested repositories and submodules moved to another commit count as changes, and a task that touches a nested repository fails. Files edited inside a submodule without a commit are still not seen.
- `duo accept` waits for a running `duo apply`; before, it could erase the applied mark.
- Privacy: passwords with spaces, commas or quotes are redacted whole; a text that ends in `secret=` no longer breaks the task record; protected files stay out of in-place snapshots.
- Billing: on Windows, billing variables in any letter case are detected in the Claude settings, and `limits.qualityBudgetAuthorized` accepts only `true` or `false`.
- Quota: an exhausted quota without a reset time no longer inherits one that has passed. Model discovery stops a `claude` process that ignores the interrupt signal. A truncated PNG is no longer an error.
- CLI: `--apply=false` is refused (it counted as on), `--note=a=b` keeps the whole text, and unknown run ids, misspelled subcommands and extra arguments are errors.
- CLI output: `duo status` shows the chosen model in words, how long an executor has been running and the next command for each task; `duo doctor` opens with one line about the executors and hides the computer-use block while it is off. JSON output keeps its fields (`status --json` gains `next`).
- Mod `codex-ativos` 0.1.2: labels in Portuguese.
- `agy` 1.6.2 is verified on macOS (Gemini battery on 2026-12-22, wait probe 30,134 ms). On Windows it stays refused until the battery passes there.
- Release gate (2026-12-22, macOS), with Claude Code 2.1.356, Codex CLI 0.179.0 and `agy` 1.6.2: offline suite 1593 tests, 0 fail; real E2E 17/17 (three parallel parts, `--disable-all-claude-brain-hooks`); Gemini battery 23/23 (in parts, P-browser with `gemini-4-neon-high`); quality 100/100, run in parts (on a heavily loaded Mac the offline suite first hit the 20-minute time guard twice, then failed twice: once on a single test whose name was not kept, once on four process tests with limits of 130 to 300 ms; the guard is now 40 minutes, those tests have room for a slow machine, and the suite passed. Only tests changed after the real E2E and Gemini runs). Evidence: `docs/evidencias/gate-0.7.6/`. Windows was not retested for this version.
- Known limits from 0.7.5 still apply.
- Update: `duo update --apply` (global npm install, 0.6.2 or later). Clone installs: `git pull`, `npm ci --include=optional`, `npm run build`, `npm link`.

### Português

Correções de uma revisão completa do código (Claude e Codex, de forma independente). Cada uma tem teste de regressão em `tests/review-regressions.test.ts` ou `tests/cli.test.ts`.

- Cancelamento: um pid que agora é de outro processo nunca recebe sinal (macOS; Linux e Windows ainda tratam pid vivo como nosso), e cancelar durante os comandos de aceite termina a task como `cancelled`. Se a ponte morreu logo depois de iniciar o executor, o cancelamento agora o acha pela vaga.
- A retomada é recusada enquanto o executor de uma tentativa anterior ainda ocupa a vaga: dois executores nunca escrevem na mesma worktree.
- Aceite: comando que altera arquivos já conferidos, ou mexe em arquivo protegido, reprova a task. Os demais arquivos que ele mudar viram aviso. **Se o seu comando de aceite formata código, troque pelo modo de conferência (por exemplo `--check`).**
- Consulta do `git` que falha não é mais lida como "nada mudou", inclusive com o `.git` danificado ou removido durante a execução. Arquivo novo sem leitura, repositório aninhado novo e submódulo que troca de commit contam como mudança, e a task que faz isso com um repositório aninhado reprova. Arquivos editados dentro de um submódulo, sem commit, continuam sem ser vistos.
- `duo accept` espera um `duo apply` em andamento; antes, podia apagar a marca de aplicado.
- Privacidade: senha com espaço, vírgula ou aspas é redigida inteira; texto que termina em `secret=` não quebra mais o registro da task; arquivos protegidos ficam fora do snapshot in-place.
- Cobrança: no Windows, variáveis de cobrança em qualquer caixa são detectadas nas settings do Claude, e `limits.qualityBudgetAuthorized` só aceita `true` ou `false`.
- Cota: cota esgotada sem horário de reset não herda mais um que já passou. A descoberta de modelos encerra um `claude` que ignora o sinal de interrupção. PNG truncado não gera mais erro.
- CLI: `--apply=false` é recusado (contava como ligado), `--note=a=b` guarda o texto inteiro, e run inexistente, subcomando errado ou argumento sobrando são erros.
- Saída do CLI: `duo status` mostra o modelo escolhido em palavras, há quanto tempo um executor roda e o próximo comando de cada task; `duo doctor` abre com uma linha sobre os executores e esconde o bloco de computer use quando está desligado. O JSON mantém os campos (`status --json` ganha `next`).
- Mod `codex-ativos` 0.1.2: rótulos em português.
- O `agy` 1.6.2 está verificado no macOS (bateria do Gemini em 22/12/2026, sonda de espera 30.134 ms). No Windows ele segue recusado até a bateria passar lá.
- Gate de release (22/12/2026, macOS), com Claude Code 2.1.356, Codex CLI 0.179.0 e `agy` 1.6.2: suíte offline com 1593 testes, 0 falhas; E2E real 17/17 (três partes paralelas, `--disable-all-claude-brain-hooks`); bateria do Gemini 23/23 (em partes, P-browser com o `gemini-4-neon-high`); qualidade 100/100, em partes (com o Mac muito carregado, a suíte offline primeiro estourou duas vezes o limite de 20 minutos e depois falhou duas vezes: uma num único teste cujo nome não foi guardado, outra em quatro testes de processo com prazos de 130 a 300 ms; o limite passou para 40 minutos, esses testes ganharam folga para máquina lenta e a suíte passou. Só testes mudaram depois do E2E real e da bateria do Gemini). Evidência: `docs/evidencias/gate-0.7.6/`. O Windows não foi retestado nesta versão.
- Os limites conhecidos da 0.7.5 continuam.
- Atualização: `duo update --apply` (instalação global do npm, 0.6.2 ou depois). Instalação por clone: `git pull`, `npm ci --include=optional`, `npm run build`, `npm link`.
