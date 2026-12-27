# Windows — redação refeita e agy 1.6.4 liberado, 27/12/2026 (2a1fe5a)

**Resultado:** nenhuma falha nos cinco arquivos, e nenhum limite de tempo estourado. "quatro executores verificam patches
próprios" passou na primeira tentativa. **O `gemini-delegate` pulou 74 de 162 testes neste PC** (ver abaixo).

Versões: codex-cli 0.179.0 (não atualizado), agy 1.6.4. Clone por fast-forward de `817fddd` para `2a1fe5a`;
`npm ci --include=optional`, build e typecheck exit 0.

## Testes

Um arquivo por vez, `--test-concurrency=1 --test-reporter=tap`, saída inteira salva neste PC. Todos exit 0, sem repetição.
A CPU é a média do processador antes e depois de cada arquivo; não foi medida durante.

| Arquivo | tests | pass | fail | skipped | todo | Tempo | CPU antes / depois |
|---|---|---|---|---|---|---|---|
| redact | 212 | 212 | 0 | 0 | 0 | 25 s | 100% / 100% |
| review-regressions | 44 | 37 | 0 | 7 | 0 | 268 s | 61% / 88% |
| delegate | 159 | 156 | 0 | 3 | 0 | 1742 s | 50% / 33% |
| gemini-adapter | 34 | 33 | 0 | 0 | 1 | 11 s | 38% / 67% |
| gemini-delegate | 162 | 88 | 0 | 74 | 0 | 585 s | 34% / 14% |

Outros programas do dono usavam a máquina, e nenhum foi fechado. Cada arquivo esperou até 20 min por CPU abaixo de 65%; no
`redact` o prazo acabou e ele rodou com a CPU em 100%. Os tempos não servem para comparar com o `817fddd`, medido com a
máquina livre.

## Pontos pedidos

- **quatro executores**: pass em 31,3 s, com o ponto de encontro novo. Uma execução só, com CPU em 50% antes do arquivo.
  Não prova o caso de CPU entre 79% e 100%, em que a versão antiga falhou 3 de 3 no `d07c9f3`.
- **Limites do redact**: todos passaram, com 100% de CPU antes e depois. Duração total de cada teste, em relógio (os testes
  só imprimem o tempo de CPU quando falham): 2 MiB de BEGINs 14 ms; 1,25 MiB com vários blocos 28 ms; "entrada hostil de
  1 MB", com todas as entradas somadas, 7,1 s.
- **agy 1.6.4/win32**: os testes das duas listas (`GEMINI_VERIFIED` e `GEMINI_IMAGE_VERIFIED`) passaram.

## Não provado aqui

- `gemini-delegate`: 74 pulados. 47 dizem "Windows sem permissão para criar symlinks"; 27 não imprimem motivo. Entre os
  pulados estão a execução do Gemini em worktree, o `apply` e as tarefas de imagem. A configuração do Windows não foi mudada.
- `review-regressions`: 7 pulados, entre eles "link simbólico chamado get-token"; os outros 6 são de POSIX, de macOS ou de
  nomes inválidos no Windows.
- `delegate`: 3 pulados, sem motivo impresso.
- `gemini-adapter`: o `todo` é "schema-valid report capture", marcado como pendente no próprio teste.
- A suíte inteira e a bateria do Gemini não rodaram neste commit, como pedido.
