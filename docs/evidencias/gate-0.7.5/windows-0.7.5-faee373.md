# Windows — correção do EPERM (faee373), 21/12/2026

Clone em `develop` = `faee373` (fast-forward de `bc40e5a`), `npm run build` exit 0.
`dist/tests/helpers.js:115` tem `maxRetries: 10, retryDelay: 200`.
Máquina ainda carregada por outras sessões (112 node, 36 claude, 2 codex); nada foi fechado.

## `node --test --test-reporter=tap dist/tests/catalog.test.js`, uma de cada vez

| # | exit | tempo | pass | fail |
|---|------|-------|------|------|
| 1 | 0 | 22 s | 18 | 0 |
| 2 | 0 | 18 s | 18 | 0 |
| 3 | 0 | 27 s | 18 | 0 |
| 4 | 1 | 60 s | 17 | 1 |
| 5 | 0 | 22 s | 18 | 0 |

Cinco execuções extras, por conta própria, para medir a frequência: 6 a 10, todas exit 0, 18/18 (17–22 s).

**EPERM: não apareceu em nenhuma das 10 execuções** (antes da correção: 2 de 3 falhavam). A correção da limpeza funcionou aqui.

## A falha da execução 4 (outra causa, não é limpeza)

Suíte "catálogo: fallbacks", teste "app-server que não responde expira, é encerrado e cai para o fallback". Texto exato:

```
not ok 3 - app-server que não responde expira, é encerrado e cai para o fallback
  duration_ms: 4057.5322
  location: 'dist\\tests\\catalog.test.js:99:5'
  failureType: 'testCodeFailure'
  error: |-
    The expression evaluated to a falsy value:

      assert.ok(pid > 0)

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.<anonymous> (dist/tests/catalog.test.js:105:16)
```

As duas asserções anteriores passaram (`sourceKind === "codex-debug-models"` e `attempts[0]` com "sem resposta"); o que faltou foi a entrada `cmd === "app-server"` no log do sandbox (`pid` indefinido).

Hipótese (não confirmada): com `appServerTimeoutMs: 500` e a máquina carregada, o app-server falso foi encerrado antes de gravar a própria linha no log — o node demorou mais de 500 ms para subir. Frequência observada: 1 em 10.
Sugestão: o teste esperar a linha do log aparecer (ou usar um timeout maior) antes de ler o pid.

## npm test

**Não executado**: a condição do pedido era as 5 passarem, e a 4ª falhou. Rodo se pedirem.
