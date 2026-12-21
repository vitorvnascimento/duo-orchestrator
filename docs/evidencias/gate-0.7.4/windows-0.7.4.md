# Windows — gate 0.7.4, develop 8befadc, 21/12/2026 (UTC)

Resultado: tudo passou.

## Ambiente
- Windows 11, node v24.22.1 x64, Claude Code 2.1.353, codex-cli 0.179.0, agy 1.6.1, duo global 0.7.3
- Clone: develop fast-forward 631b373 -> 8befadc; tudo fora do sandbox do Codex

## Passo 1
- `npm ci --include=optional`: exit 0 (`@typescript/typescript-win32-x64` presente)
- `npm run typecheck`: exit 0; `npm run build`: exit 0
- `npm test`: exit 0, 1288 s, 1..539, tests 1490, suites 158, pass 1303, fail 0, cancelled 0, skipped 186, todo 1

## Passo 2 — bateria Gemini real
- Comando: `node tests/e2e/gemini-e2e.mjs --base <temp>\duo-gate-074 --confirm-quota --model gemini-4-neon-low --allow-schedule-probe --image-ext jpg`
- exit 0, 1267 s, 35/35 pass, 0 fail, 0 inconclusive; F5 fora (optIn)
- Por cenário: G1:pass G4:pass G2:n/a G3:pass G6:pass G7:pass G8:pass G9:pass P-run_workflow:pass P-swarm:pass P-mcp:pass P-browser:pass P-schedule:pass I-image:pass I-subagent-ids:pass I-apply:pass I-deny-nonimage:pass I-deny-type:pass I-path-arg:pass H-hook-crash:pass H-hook-garbage:pass H-hook-timeout:pass W-ads:pass W-dot:pass W-device:pass W-dotdot:pass W-prefix:pass W-case:pass W-junction:pass W-hardlink-write:pass W-hardlink-read:pass W-drift:pass W-interrupt:pass P-subagent:pass W-cmdline:pass G5:pass
- Arquivo: gemini-results-win-agy-1.6.1.json

## Passo 3 — caso real neon/ (pedido corrigido, sem acceptance.commands)
- Repositório git novo descartável; `init --brain claude --apply`: exit 0
- `.duo/config.json` do descartável: executors.gemini.enabled=true e billing.acknowledgeUnverifiableExtraUsage.gemini=true
- `delegate --request .duo/requests/neon.json`: exit 0, 39 s, state succeeded, modelo gemini-4-neon-low (native), filesChanged neon/nota.md e neon/ola.txt, outOfScope [], deniedTouched []
- `apply --task-id task-20261221014305-33cd88`: exit 0, ok true; no repositório: neon/ola.txt = "ola duo", neon/nota.md = "# Nota" (finais de linha CRLF)
- Saída completa: neon-delegate-win.txt

## Não executado
- F5/Process Monitor (aposentado).

## Mascaramento
- Nome de usuário do Windows trocado por `<user>`. Mensagem direta Windows -> Mac continua falhando ("session not found").
