# Windows — duo 0.7.7 e Codex 0.180.0 instalados, 27/12/2026 (v0.7.7, aa20bdd)

**Resultado parcial:** itens 1, 2 e 4 feitos, sem erro. **Item 3 (conferência real) pendente:** a ponte bloqueou a tarefa
antes de chamar o modelo, porque falta a ciência do dono sobre uso extra na conta do Codex. Nada foi provado ainda sobre o
sandbox com as versões instaladas.

| Programa | Antes | Agora |
|---|---|---|
| duo global | 0.7.6 | **0.7.7** |
| codex-cli global | 0.179.0 | **0.180.0** |
| Claude Code | 2.1.358 | 2.1.358 |
| node | v24.22.1 | v24.22.1 |

## 1. duo

A tag `v0.7.7` aponta para `aa20bdd`; desde o `ba29ea0`, testado aqui, só mudaram documentos, README e changelog.
`duo update --apply` exit 0; `duo --version` diz 0.7.7.

## 2. Codex

Só depois do item 1. Havia uma sessão do Codex em uso; ela terminou sozinha e a instalação veio depois. Nada foi fechado.
`npm install -g @openai/codex@0.180.0` exit 0; `codex --version` diz 0.180.0; `codex login status`: "Logged in using ChatGPT".

## 3. Conferência real: pendente

Repositório descartável em Documentos, fora da pasta temporária, `isolation: worktree`, uma chamada de `duo delegate`:
exit 3, `state: blocked`, 7 s, **0 invocações do modelo**. Motivo:

> não há interface oficial para verificar se créditos/uso extra estão ativos na conta codex. Confirme a ciência em
> .duo/config.json (billing.acknowledgeUnverifiableExtraUsage.codex=true) antes de delegar.

A skill do duo diz para nunca marcar essa confirmação por conta própria, então ela foi pedida ao dono. Com o sim dele, a mesma
tarefa roda uma vez e o resultado vem em outro commit.

Controle, fora do sandbox: gravar na pasta de cima funcionou e `curl https://example.com` deu HTTP 200. `FORA.txt` não existe,
mas isso não prova nada: o Codex não chegou a rodar.

## 4. duo doctor

Exit 0 antes e depois, sem erro novo. Saíram dois avisos de versão antiga (duo e Codex) e a versão do Codex mudou; nada mais.
O doctor rodou no clone, que não tem `.duo/config.json`: lá, claude e codex já apareciam bloqueados pela mesma ciência pendente
antes da atualização.

## Não provado

- A negação do sandbox com o duo 0.7.7 e o Codex 0.180.0 instalados (item 3).
- Suíte e bateria do Gemini não foram repetidas, como pedido.
