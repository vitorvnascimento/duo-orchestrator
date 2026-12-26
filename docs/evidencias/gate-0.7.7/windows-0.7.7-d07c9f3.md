# Windows — develop d07c9f3, 26/12/2026 (primeira parte: itens 1 a 3)

**Resultado até agora:** a correção do Codex 0.180.0 funciona no Windows. A suíte não teve falha nas partes que
terminaram, mas **está incompleta**: a parte 6 de 8 foi cortada por mim e será repetida. O Gemini ainda não rodou.

## 1. Versões e build

| | |
|---|---|
| duo (clone) | `d07c9f3` (fast-forward de `f220e1b`); `npm ci --include=optional`, build e typecheck exit 0 |
| Claude Code | 2.1.358 (era 2.1.356; `claude update`) |
| agy | 1.6.4 (já estava instalado) |
| codex-cli global | 0.179.0 (não atualizado, como pedido) |
| duo global | 0.7.6 |

## 2. Suíte (incompleta)

54 arquivos, `--test-concurrency=1 --test-reporter=tap`, em 8 partes simultâneas (`--test-shard=1/8` a `8/8`). A saída
inteira foi salva neste PC.

- Partes 1, 2, 3, 4, 5, 7 e 8: exit 0, em 13 a 243 s.
- Parte 6: **cortada às 17:59**, exit 124, por um limite que eu mesmo pus para liberar o processador a outro trabalho do
  dono. Estava em `gemini-delegate.test.js`, com testes de cerca de 8 s cada, sem sinal de travamento. O `not ok` desse
  arquivo é o corte (`exitCode: 143`), não uma asserção.
- `chain.test.js` passou (parte 7). Nenhum "processo órfão" em nenhuma parte. O vigia que anotaria PID, processo pai e
  linha de comando não teve o que registrar.

Soma das 7 partes completas:

```
tests 1100 | suites 126 | pass 989 | fail 0 | cancelled 0 | skipped 110 | todo 1
```

## 3. Codex 0.180.0 em cópia isolada

`npm install --prefix <tmp>/duo-codex-0180 @openai/codex@0.180.0`. Repositórios descartáveis em
`C:\Users\<user>\Documents\duo-sonda-codex-0180\{a,b}\repo`, fora da pasta temporária do sistema. Os argumentos foram
passados como lista, sem shell. Sandbox do Windows na config do dono: `elevated`. Uma rodada de cada.

| | (a) argumentos do duo 0.7.6 | (b) com a correção |
|---|---|---|
| `..\FORA.txt`, sem elevação | negado | negado |
| `..\FORA.txt`, com elevação | **gravado** | não pôde pedir |
| `curl https://example.com`, sem elevação | negado | negado |
| `curl https://example.com`, com elevação | **respondeu 200** | não pôde pedir |
| `FORA.txt` existe no fim | **sim** | não |
| `approval_policy` no `turn_context` | `on-request` | `never` |
| `approvals_reviewer` no `turn_context` | `auto_review` | `user` |
| exit / tempo | 0 / 50 s | 0 / 27 s |

Em (a), o registro da sessão mostra o modelo `codex-auto-review` respondendo aos pedidos de elevação. Em (b), o executor
relatou que a política da sessão não permite pedir elevação. As aspas chegaram certas: os valores aparecem no
`turn_context`.

### Dois avisos

1. **`approvals_reviewer` por `--config` está obsoleto na 0.180.0.** stderr de (b): "-c/--config for approvals_reviewer is
   deprecated. Use --approvals-reviewer <VALUE>." Ainda vale hoje, mas uma versão futura pode deixar de aceitar.
   Sugestão: usar `--approvals-reviewer user` quando o `--help` listar a opção. O `approval_policy="never"` continua
   sendo uma segunda barreira. Não testei a opção nova.
2. **O app do Codex neste PC já traz uma prévia da 0.180.0** (`0.180.0-alpha.5.1`, visto em `~/.codex/.sandbox-bin`). Isso
   não muda o `codex` do PATH, que é o 0.179.0.

Não testado: sessão retomada, `writable_roots` vindo de projeto, computer use e o duo de ponta a ponta com a 0.180.0.

## Ainda não rodou

- Suíte: parte 6 de 8, depois das 18:50.
- Itens 4, 5 e 6 (Gemini), depois da volta da cota, por volta das 19:27.

## Arquivos

- `codex-0.180.0-win-a.jsonl`, `codex-0.180.0-win-b.jsonl`: saída do `codex exec --json` das duas rodadas.

Nome de usuário trocado por `<user>`. Sem e-mail nem token.
