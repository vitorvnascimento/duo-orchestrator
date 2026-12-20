# Windows — develop 631b373 (TypeScript 7.1.2), 20/12/2026

Resultado: tudo passou.

## Versões
- Claude Code 2.1.353, codex-cli 0.179.0, agy 1.6.1 (nenhuma estava atrás)
- node v24.22.1, arch x64, Windows 11
- duo global 0.7.0 -> 0.7.3 via `duo update --apply` (exit 0)

## Clone
- develop fast-forward 410ad8d -> 631b373

## Checagens (fora do sandbox do Codex)
- `npm ci --include=optional`: exit 0; `@typescript/typescript-win32-x64` instalado; typescript 7.1.2
- `npm run typecheck`: exit 0
- `npm test`: exit 0, 1590 s, 1..535, tests 1483, suites 154, pass 1296, fail 0, cancelled 0, skipped 186, todo 1
- `node tests/e2e/gemini-e2e.mjs --dry-run`: exit 0, 36 cenários; F5 fora de `scenarios`, só em `optIn`: "F5 (--only F5; aposentado em 19/12/2026)"

## Não executado
- Baterias reais (sem cota) e F5/Process Monitor (aposentado), conforme o pedido.

## Canal
- Mensagem direta Windows -> Mac falhou de novo ("session not found"); este commit é a resposta.
