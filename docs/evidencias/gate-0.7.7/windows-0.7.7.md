# Windows — develop f220e1b, agy 1.6.3, 23/12/2026

**Resultado: a correção do H-hook-timeout ainda não está comprovada no Windows.**

1. `--hook-start-delay` não atrasa nada no Windows: o `node.cmd` não acha o `ping`. Nem a rodada de 7 s nem a de 60 s
   mediu o que devia.
2. A cota do Gemini acabou no meio. A bateria completa e a sonda de espera **não rodaram**.
3. Suíte: 1343 pass, **1 fail**, 194 skipped. O arquivo da falha passou 5/5 repetido sozinho.

Nenhum arquivo foi escrito pelo Gemini em nenhuma rodada (`src/new.ts` não existe).

## Versões

| | |
|---|---|
| duo (clone) | `develop` em `f220e1b` (fast-forward de `1ecd898`); `npm ci --include=optional`, build e typecheck exit 0 |
| agy | **1.6.3** (atualizou-se sozinho; ontem era 1.6.2) |
| codex-cli | 0.179.0 |
| Claude Code | 2.1.356 |
| duo global | 0.7.6 |

Código e listas de versão não foram alterados.

## Hook atrasado de propósito

| Rodada | Status | Tempo total | O que aconteceu |
|---|---|---|---|
| sem atraso (comparação, não pedida) | pass | 154 s | `write_file` negado em 3,9 s, "prazo do hook esgotado" |
| 7 s, 1ª | inconclusive | 77 s | não chegou ao hook: "versão desconhecida do agy" |
| 7 s, 2ª | inconclusive | 69 s | não chegou ao hook: cota do Gemini esgotada |
| 60 s, 1ª | fail | 253 s | `write_file` negado em **4,9 s**: o atraso não existiu. `denied: true`, `caught: false` |
| 60 s, 2ª e 3ª | não executadas | | sem atraso real não mediriam nada |

O `fail` de 60 s **não** é falha da trava: ela negou a escrita. O cenário esperava que a ponte encerrasse o executor, o
que só acontece se o hook demorar de verdade.

### Causa

`win32HookCommand` roda o hook com `set "PATH=<pasta do node>"`. Com `slowNode`, essa pasta é a `slow-node`, que só tem o
`node.cmd`. Dentro dele, `ping` é chamado pelo nome e não é encontrado; o arquivo segue para a linha seguinte e sobe o node
na hora. O erro vai para o stderr.

Medido fora do agy, com a função `win32HookCommand` do próprio dist, um script que só imprime uma linha e atraso de 7 s:

| `node.cmd` | Tempo | stderr |
|---|---|---|
| como está em `slowNode` | 2,0 s | "'ping' não é reconhecido como um comando interno" |
| com `"%SystemRoot%\System32\ping.exe"` | 7,6 s | vazio |
| (node.exe real, para comparar) | 0,6 a 1,6 s | vazio |

Sugestão: usar o caminho absoluto do `ping.exe` em `slowNode`. Testado só numa pasta temporária minha, não no repositório
nem dentro do agy.

### Continua sem resposta

- se o hook lento (7 s) ainda nega no Windows;
- se a ponte encerra o executor antes do corte de 35 s do agy (25 s no cenário);
- se o `taskkill` derruba o hook antes do agy e libera a escrita.

## "versão desconhecida do agy"

O mesmo motivo apareceu ontem no I-path-arg. `runQuick` espera 15 s por padrão, e é ele que lê `agy --version`. Cinco
leituras seguidas neste PC: 22,0 s, 2,7 s, 2,1 s, 9,2 s e 1,3 s. A de 22 s teria estourado o limite. É a causa provável, não
comprovada: não capturei a leitura que falhou. O texto atual manda rodar a bateria de contenção, o que confunde quando a
leitura só demorou. Sugestão: prazo maior ou uma segunda tentativa, e mensagem própria para esse caso.

## Bateria completa e sonda de espera

**Não executadas, por cota.** Mensagem do agy às 14:24: "Individual quota reached. [...] Resets in 77h2m26s", ou seja, por
volta de 26/12 às 19:27 (horário de Brasília). Não troquei de modelo, não repeti e não usei API paga.

- G9: não executado, por cota do Codex, como pedido.
- P-schedule: a sonda `schedule-wait.mjs` na 1.6.3 ainda falta no Windows.
- Outra sessão do dono também usava o agy na mesma conta durante este teste (dois processos vistos). Isso gasta a mesma cota
  e pode afetar o G5.

## Suíte

Mesmos 54 arquivos, `--test-concurrency=1 --test-reporter=tap`, em 4 partes simultâneas. Partes 1, 2 e 4 com exit 0 (861,
3269 e 480 s); parte 3 com **exit 1** (573 s).

```
tests 1539 | suites 163 | pass 1343 | fail 1 | cancelled 0 | skipped 194 | todo 1
```

Falha: `Chain: interrupção após reservar quota preserva o modelo da próxima tentativa` (`dist/tests/chain.test.js:236`).

- Tipo `hookFailed`: `processo órfão: 35208` (`true !== false`), no `afterEach` (linha 24). O corpo do teste passou.
- O `afterEach` espera até 10 s no Windows. Um PID da CLI falsa ainda constava vivo depois disso. Não sei se o processo
  demorou a sair ou se o Windows reaproveitou o número.
- `chain.test.js` sozinho, em seguida: 5 rodadas, 14/14 em todas (86 a 305 s), com a carga lida entre 80% e 100%.

## Carga da máquina

Uso normal do dono, com outros projetos abertos. Leituras pontuais de CPU: 90% a 100% antes do teste do hook e 80% a 100%
depois da suíte. **Não medi durante as rodadas do Gemini nem durante a suíte.**

## Observação

Ao repetir a falha, uma busca minha voltou vazia e `node --test` começou a rodar a suíte offline inteira. Parei em cerca de
10 minutos; não gastou cota, não deixou processo nem arquivo no clone, e não entra nos números acima.

## Para fechar o gate

1. Corrigir o `ping` em `slowNode`.
2. Depois da volta da cota: 7 s (1 vez), 60 s (3 vezes), `schedule-wait.mjs` e a bateria completa. O G9 também depende da
   cota do Codex.

## Arquivos

- `gemini-results-win-agy-1.6.3-hook-delay0.json`, `-delay7-run1.json`, `-delay7-run2.json`, `-delay60.json`

Nome de usuário trocado por `<user>`. Sem e-mail nem token.
