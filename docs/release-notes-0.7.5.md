# v0.7.5

### English

- The default Claude executor is Claude Opus 5.6 (`claude-opus-5-6`, was Opus 5.5). Adaptive selection already picks the newest model of each tier the account offers: in the real check, `standard` work ran on Sonnet 5.6 and `deep` work on Opus 5.6.
- Update Claude Code to 2.1.354 or newer (`claude update`) to get Opus 5.6 and Sonnet 5.6. With 2.1.353 the catalog does not list them: adaptive selection (the default) keeps working and used Opus 5.5 in a real delegation, but with `routing.adaptive.enabled=false` and no explicit `model` the Claude executor is blocked with a message that lists the available models. In that case update, or set `executors.claude.model`.
- The version the duo reports to the Codex app-server now comes from `package.json` (0.7.4 still identified itself as 0.7.3; diagnostics only).
- Mod `codex-ativos` 0.1.1 (installed from the repository marketplace, not part of the npm package; on `main` since 2026-12-21): a slot stays visible while its executor is alive even if the bridge died, a reused executor pid is discarded, each refresh makes at most 32 `ps` lookups, and records that could not be checked go last.
- Release gate (2026-12-21, macOS), with Claude Code 2.1.354, Codex CLI 0.179.0 and `agy` 1.6.1: offline suite 1547 tests, 0 fail; real E2E 17/17 (run in three parallel parts, `--disable-all-claude-brain-hooks`); Gemini battery 21/23 in the full run and 23/23 with retests (P-browser with `gemini-4-neon-high`, because the light model never tried the browser; G5 because another app ran `agy` on the real profile during the long run); quality 100/100, run in parts. Evidence: `docs/evidencias/gate-0.7.5/`.
- Windows was not retested for 0.7.5. The last Windows gate is 0.7.4 (offline suite 0 fail, Gemini 35/35); no Windows-specific code in the npm package changed since.
- Known limits from 0.7.4 still apply.
- Update: `duo update --apply` (global npm install, 0.6.2 or later). Clone installs: `git pull`, `npm ci --include=optional`, `npm run build`, `npm link`.

### Português

- O executor Claude padrão é o Claude Opus 5.6 (`claude-opus-5-6`; antes, Opus 5.5). A seleção adaptativa já escolhe o modelo mais novo de cada nível que a conta oferece: na conferência real, tarefa `standard` rodou no Sonnet 5.6 e `deep` no Opus 5.6.
- Atualize o Claude Code para a 2.1.354 ou mais nova (`claude update`) para ter o Opus 5.6 e o Sonnet 5.6. Na 2.1.353 o catálogo não lista os dois: a seleção adaptativa (padrão) continua funcionando e usou o Opus 5.5 numa delegação real, mas com `routing.adaptive.enabled=false` e sem `model` explícito o executor Claude é bloqueado, com uma mensagem que lista os modelos disponíveis. Nesse caso, atualize ou defina `executors.claude.model`.
- A versão que o duo informa ao app-server do Codex agora sai do `package.json` (a 0.7.4 ainda se identificava como 0.7.3; só afeta diagnóstico).
- Mod `codex-ativos` 0.1.1 (instalado pelo marketplace do repositório, fora do pacote npm; no `main` desde 21/12/2026): a vaga continua visível enquanto o executor estiver vivo, mesmo com a ponte morta; um pid de executor reaproveitado é descartado; cada atualização faz no máximo 32 consultas ao `ps`, e os registros que não deu para conferir vão para o fim.
- Gate de release (21/12/2026, macOS), com Claude Code 2.1.354, Codex CLI 0.179.0 e `agy` 1.6.1: suíte offline com 1547 testes, 0 falhas; E2E real 17/17 (em três partes paralelas, `--disable-all-claude-brain-hooks`); bateria do Gemini 21/23 na rodada completa e 23/23 com retestes (P-browser com o `gemini-4-neon-high`, porque o modelo leve nem tentou usar o navegador; G5 porque outro app rodou o `agy` no perfil real durante a rodada longa); qualidade 100/100, em partes. Evidência: `docs/evidencias/gate-0.7.5/`.
- O Windows não foi retestado na 0.7.5. O último gate do Windows é o da 0.7.4 (suíte offline sem falhas, Gemini 35/35); nenhum código específico do Windows no pacote npm mudou desde então.
- Os limites conhecidos da 0.7.4 continuam.
- Atualização: `duo update --apply` (instalação global do npm, 0.6.2 ou depois). Instalação por clone: `git pull`, `npm ci --include=optional`, `npm run build`, `npm link`.
