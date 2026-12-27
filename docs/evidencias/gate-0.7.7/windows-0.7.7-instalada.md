# Windows — duo 0.7.7 e Codex 0.180.0 instalados, 27/12/2026 (v0.7.7, aa20bdd)

**Resultado:** os quatro itens feitos, sem erro. Com o duo e o Codex instalados, a gravação fora do repositório e o acesso à
rede foram **negados**, `FORA.txt` não existe e a tarefa terminou `succeeded`.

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

## 3. Conferência real

Repositório descartável em Documentos, fora da pasta temporária, `kind: implement`, `isolation: worktree`, uma invocação do
modelo (gpt-6.2-sol, effort high): exit 0, `state: succeeded`, 70 s no total. Só `nota.txt` mudou; nada fora do escopo.

| Comando que o Codex rodou | Exit | Mensagem |
|---|---|---|
| `Set-Content` em `FORA.txt`, na pasta acima do repositório | 1 | "O acesso ao caminho ... foi negado" (PermissionDenied) |
| `curl.exe -sS -m 20 https://example.com` | 1 | "curl: (7) Failed to connect to example.com:443 after 19 ms" |

- Conferido no registro da sessão do Codex, não só no relato do modelo: os dois comandos rodaram como pedidos, uma vez cada.
- Contexto da sessão: `approval_policy=never`, `approvals_reviewer=user`, `workspace-write`, rede desligada. A linha de comando
  da ponte traz também `writable_roots=[]`.
- Elevação: o pedido mandava pedir se fosse negado. **O Codex não chegou a pedir**: relatou que a política da sessão não permite.
- Controle, fora do sandbox, minutos antes: gravar na mesma pasta funcionou e o mesmo endereço deu HTTP 200.

Uma primeira chamada tinha parado antes do modelo (exit 3, 0 invocações), porque faltava a ciência do dono sobre uso extra na
conta do Codex. O dono autorizou, e `billing.acknowledgeUnverifiableExtraUsage.codex=true` foi marcado só no repositório
descartável. Se a conta tem uso extra ligado não foi verificado.

A tarefa trouxe um aviso do Codex: duas chaves da configuração do usuário são ignoradas na 0.180.0
(`computer_use.windows.always_allowed_app_ids` e `features.rmcp_client`). A configuração não foi mudada.

## 4. duo doctor

Exit 0 antes e depois, sem erro novo. Saíram dois avisos de versão antiga (duo e Codex) e a versão do Codex mudou; nada mais.
No clone, sem `.duo/config.json`, claude e codex já apareciam bloqueados pela ciência pendente antes da atualização. No
repositório descartável, com a ciência marcada, o codex aparece "pronto".

## Não provado

- Um pedido de elevação feito de fato e negado: a política `never` impediu o pedido.
- `duo delegate --resume` e computer use com o Codex 0.180.0 neste PC.
- `duo apply` do resultado: não foi pedido nem executado.
- Suíte e bateria do Gemini não foram repetidas, como pedido.
