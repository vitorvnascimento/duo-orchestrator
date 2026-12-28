# Windows — duo 0.7.7 e Codex 0.180.0

## Retomada com Codex real

Após um timeout provocado, o duo salvou a sessão e encerrou o processo e o filho.
`duo delegate --resume` retomou a mesma sessão nativa e terminou em `succeeded`.
O teste de aceitação passou (saída 0).

O dono confirmou que o uso extra estava desligado e autorizou a opção local
`billing.acknowledgeUnverifiableExtraUsage.codex` só para essa rodada com a assinatura.
Ao final, a opção foi desligada e conferida (`ackOff: true`).

## Cópia de `2d89726`

Build e typecheck passaram. A seleção teve **132 testes aprovados, 0 falhas e 33 pulados**.
A suíte completa não rodou. Os arquivos em `dist/tests/` foram os seguintes.

- `apply-rollback.test.js`, `computer-use-gates.test.js`, `computer-use-doctor.test.js`,
  `computer-use-contracts.test.js`, `computer-use-evidence.test.js`, `computer-use-slots.test.js`
  e `computer-use-runtime.test.js` (116 aprovados e 30 pulados).
- `delegate.test.js` com o filtro `retom|resume|apply|quatro executores verificam patches`
  (16 aprovados e 3 pulados).

Com Codex simulado, `duo apply` aplicou o patch no caso comum e recusou uma junção NTFS
que apontava para fora do projeto. O arquivo externo permaneceu intacto.
O duo recusou computer use no Windows antes de chamar o executor. O recurso exige macOS.

## Não provado

`duo apply` com link simbólico real. O Windows negou a criação do link (`EPERM`).
