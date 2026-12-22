# Windows — v0.7.5, develop bc40e5a, 21/12/2026

Resultado: versões e passo 4 ok; `npm test` com 2 falhas intermitentes de limpeza (EPERM), não de lógica.

## Versões
- Claude Code 2.1.354 (atualizado de 2.1.353 com `claude update`), codex-cli 0.179.0, agy 1.6.1
- duo global 0.7.4 -> 0.7.5 (`duo update --apply`, exit 0); node v24.22.1 x64

## Clone
- develop fast-forward be68c3c -> 4da3ab0 -> bc40e5a; `npm ci --include=optional` exit 0; `npm run build` exit 0

## npm test (bc40e5a)
- exit 1, 4186 s (o normal aqui é ~1300 s), 1..541, tests 1492, suites 158, pass 1301, fail 2, cancelled 0, skipped 188, todo 1
- Falhas, as duas em dist/tests/catalog.test.js, failureType `hookFailed`, no afterEach -> `cleanup()` -> `rmSync` de tests/helpers:
  - "catálogo: fallbacks" > "app-server ausente → debug models, marcado como fallback frágil, com o motivo e revalidação em 1 h"
  - "cache por versão e modelos configurados" > "cada atualização de CLI invalida antes de 6 h; versões iguais usam cache"
  - erro: `EPERM, Permission denied: 'C:\Users\<user>\AppData\Local\Temp\duo-test-XXXXXX'`
- As asserções dos dois testes não falharam; o que falhou foi apagar a pasta temporária. Sobra só `duo-test-XXXXXX\repo` vazia.
- Repetição só do arquivo (`node --test --test-reporter=tap dist/tests/catalog.test.js`), 3 vezes: 18/18 pass; 16 pass / 2 fail (mesmo EPERM); 16 pass / 2 fail.
- Contexto: máquina carregada por outras sessões do Claude (131 processos node de conectores, 36 claude, 8 codex, CPU ~42%). Nenhum processo de teste do duo sobrando. Nas rodadas de 20-21/12 (631b373, 8befadc), com a máquina mais livre, esse arquivo passou.
- O diff 8befadc..bc40e5a em tests/catalog.test.ts e src/adapters/catalog.ts só troca claude-opus-5-5 por 5-6 e a versão do CLIENT_INFO; nada de limpeza.
- Sugestão: `rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })` no cleanup de tests/helpers.ts (no Windows um filho recém-encerrado ainda segura a pasta por instantes).
- Um `npm test` iniciado antes em 4da3ab0 foi interrompido por mim quando chegou o pedido da 0.7.5; sem totais.

## Passo 4 — `duo models --refresh`
- exit 0; aparecem `claude-opus-5-6` (nível deep, "recomendado pelo fornecedor") e `claude-sonnet-5-6` (nível standard)

## Mascaramento
- Nome de usuário do Windows trocado por `<user>`.
