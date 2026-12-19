# Windows: 0.7.3 no `410ad8d` (19/12/2026)

Claude Code 2.1.353, codex-cli 0.179.0, agy 1.6.1, node v24.22.1, Windows 11. Resultado: 0 fail, 0 inconclusive.
Os cenários com modelo usaram `gpt-6.3-astra` com effort `high` (conferido no rollout) como cérebro e Gemini como executor; nenhuma inferência do Claude.

| Etapa | Saída | Tempo | Resultado |
|---|---|---|---|
| `npm ci` / `npm run build` | 0 / 0 | 8 s / 6 s | ok |
| `npm test` | 0 | 2233 s | 1..535, tests 1483, suites 154, pass 1296, fail 0, cancelled 0, skipped 186, todo 1 |
| Sonda `schedule-wait.mjs` (1.6.1/win32) | 0 | 53 s | waited true, 7/7, disparo em 30.089 ms |
| Bateria `gemini-e2e.mjs --image-ext jpg` | 3 (F5 manual) | 1619 s | 35 pass, 0 fail, 0 inconclusive; F5 manual (não executado), G2 n/a |
| Codex cérebro, `duo delegate` aprovado fora do sandbox | 0 | 213 s | delegou direto, sem limpar a variável; Gemini succeeded; `duo apply`; `node check.mjs` 0 |
| `duo delegate` dentro do sandbox (sem aprovação) | 1 | 36 s | rejected, "duo delegate está rodando dentro do sandbox do Codex…", 0 tasks |

A sonda e a bateria rodaram com o build do `30cbd42`; `git diff 30cbd42 410ad8d -- src tests schemas package.json` é vazio. O 1.6.1/win32 foi liberado só numa cópia descartável (`GEMINI_VERIFIED`, `GEMINI_IMAGE_VERIFIED`, `SCHEDULE_WAIT_VERIFIED`). `npm ci`, build e `npm test` rodaram no `410ad8d`.

## Correção do sandbox (`codex-sandbox-win.json`)

- No codex-cli 0.179.0 o comando aprovado (`codex exec --approve-for-me`) ainda roda como o usuário real com `CODEX_SANDBOX_NETWORK_DISABLED=1`. O cenário exercita a correção.
- Aprovado, sem limpar a variável: `duo delegate` criou a task e o Gemini executou. Três sessões: skill do `30cbd42` (pass, 257 s), skill do `410ad8d` (pass, 213 s) e uma em que o roteiro de teste não tinha liberado `node check.mjs` em `acceptance.allowedCommands`: o duo bloqueou antes de chamar o Gemini e o cérebro parou para pedir autorização. Essa terceira é falha do roteiro, não do duo; mesmo nela o delegate não foi recusado por sandbox.
- Dentro do sandbox (usuário `CodexSandboxOffline`, variável em 1): recusa com a mensagem esperada, antes de criar task.
- Função direta, fora do sandbox, com a variável em 1: `inCodexSandbox` devolve true no build do `208454a` e false no do `30cbd42`.
- Fora do sandbox com a variável em 1, `duo doctor` mostra agy 1.6.1 "verificada: sim" (na cópia liberada) e `duo recommend` lista os candidatos normalmente.

## Observação: git dentro do sandbox do Codex no Windows

Dentro do sandbox os comandos rodam como `CodexSandboxOffline` e o git recusa o repositório ("detected dubious ownership", dono é o usuário real). Efeitos vistos:

- `duo doctor`: "raiz do repositório ilegível", codex "não encontrado no PATH", agy "versão ?" com EPERM na sonda em `%LOCALAPPDATA%\duo\gemini-state\probes`.
- `duo recommend --kind implement --paths …`: sai com 1 e o erro do git. `duo recommend --request …` funcionou na sessão do cérebro.

A skill diz que `duo recommend` funciona dentro do sandbox. Não verifiquei se isso já acontecia no codex-cli 0.178.0. A recusa do `duo delegate` não depende disso.

## Não coberto

F5 (Process Monitor) não executado, por decisão do dono. `real-e2e.mjs` não inicia no Windows (`/bin/zsh`), limitação conhecida. Claude como executor ou cérebro não foi exercitado nesta rodada. Nome de usuário trocado por `<user>`.
