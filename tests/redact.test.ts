import { spawnSync } from "node:child_process";
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { createStreamRedactor, redact, redactDeep } from "../src/redact.js";
import { sanitizeEventLine } from "../src/adapters/sanitize.js";

/** CPU deste processo: relógio de parede reprovava só porque a máquina estava cheia. */
const cpuMs = (): number => process.cpuUsage().user / 1000;

describe("formatos adicionais de segredos", () => {
  it("redige Google API keys com exatamente 35 caracteres após AIza", () => {
    const token = `AIza${"aZ09_-".repeat(5)}abcde`;
    assert.equal(redact(`saída: ${token}.`), "saída: <redacted>.");
    assert.equal(redact(token.slice(0, -1)), token.slice(0, -1));
    assert.equal(redact(`${token}a`), `${token}a`);
  });

  for (const prefix of ["sk_live_", "sk_test_", "rk_live_", "rk_test_"]) {
    it(`redige Stripe ${prefix} com pelo menos 16 caracteres alfanuméricos`, () => {
      for (const length of [16, 32]) {
        assert.equal(redact(`token: ${prefix}${"aZ09".repeat(length / 4)}`), "token: <redacted>");
      }
      const shortToken = `${prefix}${"a".repeat(15)}`;
      assert.equal(redact(shortToken), shortToken);
    });
  }

  it("redige npm tokens com exatamente 36 caracteres alfanuméricos", () => {
    const token = `npm_${"aZ09".repeat(9)}`;
    assert.equal(redact(`(${token})`), "(<redacted>)");
    assert.equal(redact(token.slice(0, -1)), token.slice(0, -1));
    assert.equal(redact(`${token}a`), `${token}a`);
  });

  for (const label of ["PRIVATE KEY", "RSA PRIVATE KEY", "EC PRIVATE KEY", "ENCRYPTED PRIVATE KEY", "OPENSSH PRIVATE KEY"]) {
    it(`redige blocos PEM ${label} com quebras reais ou escapadas`, () => {
      for (const newline of ["\n", "\r\n", "\\n", "\\r\\n"]) {
        const pem = `-----BEGIN ${label}-----${newline}cHJpdmF0ZS1rZXk=${newline}-----END ${label}-----`;
        assert.equal(redact(`antes${newline}${pem}${newline}depois`), `antes${newline}<redacted>${newline}depois`);
      }
    });
  }

  it("redactDeep remove PEM de objetos e arrays sem corromper JSON ou alterar a entrada", () => {
    const pem = "-----BEGIN RSA PRIVATE KEY-----\ncHJpdmF0ZS1rZXk=\n-----END RSA PRIVATE KEY-----";
    const input = { output: pem, nested: { secret: pem, text: `antes\n${pem}\ndepois` }, items: [pem], count: 3 };
    const expected = { output: "<redacted>", nested: { secret: "<redacted>", text: "antes\n<redacted>\ndepois" }, items: ["<redacted>"], count: 3 };
    assert.deepEqual(redactDeep(input), expected);
    assert.deepEqual(JSON.parse(redact(JSON.stringify(input))), expected);
    assert.equal(input.output, pem);
  });

  it("redige múltiplos blocos separadamente e aceita END privado com outro rótulo", () => {
    const rsa = "-----BEGIN RSA PRIVATE KEY-----\nYWJj\n-----END RSA PRIVATE KEY-----";
    const ec = "-----BEGIN EC PRIVATE KEY-----\nZGVm\n-----END EC PRIVATE KEY-----";
    assert.equal(redact(`${rsa}\ntexto\n${ec}`), "<redacted>\ntexto\n<redacted>");
    for (const label of ["PRIVATE KEY", "EC PRIVATE KEY"]) {
      const mismatched = rsa.replace("END RSA PRIVATE KEY", `END ${label}`);
      assert.equal(redact(mismatched), "<redacted>");
    }
  });

  it("não combina delimitadores PEM pertencentes a strings JSON diferentes", () => {
    const input = { begin: "-----BEGIN PRIVATE KEY-----\nYWJj", end: "-----END PRIVATE KEY-----", count: 3 };
    assert.deepEqual(redactDeep(input), { ...input, begin: "<redacted>", end: "<redacted>" });
  });

  it("redige PEM truncado até o fim do texto, inclusive BEGINs repetidos", () => {
    const truncated = "-----BEGIN PRIVATE KEY-----\nMIIEsecretbody truncated";
    assert.equal(redact(`log: ${truncated}`), "log: <redacted>");
    assert.equal(redact(`${truncated}\n${truncated}`), "<redacted>");
    assert.equal(redact(`log: ${truncated}\n"conteúdo privado" \\`), "log: <redacted>");
  });

  it("redige cauda truncada com END sem BEGIN até o delimitador", () => {
    for (const label of ["PRIVATE KEY", "RSA PRIVATE KEY", "OPENSSH PRIVATE KEY"]) {
      const tail = `cHJpdmF0ZS1rZXk=\n-----END ${label}-----\npúblico`;
      assert.equal(redact(tail), "<redacted>\npúblico");
      assert.deepEqual(redactDeep({ tail, after: "público" }), { tail: "<redacted>\npúblico", after: "público" });
    }
  });

  it("redactDeep falha fechado em PEM truncado: preserva o que vem antes e redige o que vem depois do bloco aberto", () => {
    for (const ending of ["", "\n-----END PRIVATE KEY-----"]) {
      const pem = `-----BEGIN RSA PRIVATE KEY-----\nMIIEsecretbody${ending}`;
      const neighbor = 'texto "vizinho" \\';
      const input = { before: neighbor, output: `log: ${pem}`, after: neighbor, items: [pem, `${pem}\n"aspas" \\`, `${pem}\\`] };
      const suffix = ending ? '\n"aspas" \\' : "";
      const expected = ending
        ? { before: neighbor, output: "log: <redacted>", after: neighbor, items: ["<redacted>", `<redacted>${suffix}`, "<redacted>\\"] }
        : { before: neighbor, output: "log: <redacted>", after: "<redacted>", items: ["<redacted>", "<redacted>", "<redacted>"] };
      assert.deepEqual(redactDeep(input), expected);
      assert.deepEqual(JSON.parse(redact(JSON.stringify(input))), expected);
      assert.ok(!JSON.stringify(redactDeep(input)).includes("MIIEsecretbody"));
    }
  });

  it("redactDeep não vaza o corpo de um PEM partido entre strings (ex.: array de linhas)", () => {
    const lines = ["-----BEGIN PRIVATE KEY-----", "MIIEsecretbody1", "MIIEsecretbody2", "-----END PRIVATE KEY-----", "depois"];
    const output = redactDeep({ antes: "antes", lines });
    assert.deepEqual(output, { antes: "antes", lines: ["<redacted>", "<redacted>", "<redacted>", "<redacted>", "depois"] });
  });

  it("redige 2 MiB de BEGINs sem END em menos de um segundo", () => {
    const line = `-----BEGIN PRIVATE KEY-----\n${"a".repeat(50)}\n`;
    const text = line.repeat(Math.ceil(2 * 1024 * 1024 / line.length));
    const started = cpuMs();
    const output = redact(text);
    const elapsed = cpuMs() - started;
    assert.equal(output, "<redacted>");
    assert.ok(elapsed < 1000, `redação de ${text.length} bytes levou ${elapsed.toFixed(1)} ms`);
  });

  it("preserva hashes git, UUIDs, palavras e caminhos comuns", () => {
    const text = "0123456789abcdef0123456789abcdef01234567 550e8400-e29b-41d4-a716-446655440000 AIza npm_config_cache /repo/src/redact.ts";
    assert.equal(redact(text), text);
  });

  it("preserva blocos PEM públicos e certificados", () => {
    for (const label of ["PUBLIC KEY", "RSA PUBLIC KEY", "CERTIFICATE"]) {
      const pem = `-----BEGIN ${label}-----\nYWJj\n-----END ${label}-----`;
      assert.equal(redact(pem), pem);
    }
  });
});

describe("redação por stream", () => {
  const begin = "-----BEGIN PRIVATE KEY-----";
  const end = "-----END PRIVATE KEY-----";

  it("redige linhas de PEM até END e retoma redação normal no sufixo", () => {
    const stream = createStreamRedactor();
    assert.equal(stream(`antes ${begin}`), "antes <redacted>");
    assert.equal(stream("cHJpdmF0ZS1rZXk="), "<redacted>");
    assert.equal(stream(`corpo ${end} depois sk-${"a".repeat(20)}`), "<redacted> depois <redacted>");
    assert.equal(stream("público"), "público");
  });

  it("deltas JSON dentro do bloco são marcações válidas e preservam sufixo após END", () => {
    const stream = createStreamRedactor();
    const delta = (text: string) => JSON.stringify({ type: "stream_event", event: { delta: { type: "text_delta", text } } });
    assert.equal(JSON.parse(stream(delta(begin))).event.delta.text, "<redacted>");
    assert.deepEqual(JSON.parse(stream(delta("cHJpdmF0ZS1rZXk="))), { redacted: "private-key" });
    assert.equal(JSON.parse(stream(delta(`${end} público`))).event.delta.text, "<redacted> público");
    assert.equal(stream(delta("público")), delta("público"));
  });

  it("EOF sem END falha fechado, sem contaminar outro stream", () => {
    const stream = createStreamRedactor();
    stream(JSON.stringify({ text: begin }));
    assert.deepEqual(JSON.parse(stream(JSON.stringify({ text: "corpo" }))), { redacted: "private-key" });
    assert.equal(stream("mesmo sem JSON"), "<redacted>");
    assert.equal(createStreamRedactor()("outro stream"), "outro stream");
  });

  it("BEGIN além do truncamento de logs ainda inicia redação antes de cortar a linha", () => {
    const stream = createStreamRedactor();
    sanitizeEventLine("codex", `${"x".repeat(2100)}${begin}`, stream);
    assert.equal(sanitizeEventLine("codex", "cHJpdmF0ZS1rZXk=", stream), "<redacted>");
    sanitizeEventLine("codex", end, stream);
    assert.equal(sanitizeEventLine("codex", "público", stream), "público");
  });

  it("raciocínio continua omitido quando um bloco aberto num evento anterior redige o campo type", () => {
    const codex = createStreamRedactor();
    const reasoning = (text: string) => JSON.stringify({ type: "item.completed", item: { id: "r1", type: "reasoning", text } });
    for (const text of [`pensando ${begin}`, `${end} RACIOCINIO_INTERNO`]) {
      const out = sanitizeEventLine("codex", reasoning(text), codex);
      assert.ok(!out.includes("RACIOCINIO_INTERNO") && !out.includes("pensando"), out);
      assert.equal(JSON.parse(out).item.omitted, true);
    }
    const claude = createStreamRedactor();
    const message = (content: unknown[]) => JSON.stringify({ type: "assistant", message: { role: "assistant", content } });
    sanitizeEventLine("claude", message([{ type: "thinking", thinking: `pensando ${begin}` }]), claude);
    const out = sanitizeEventLine("claude", message([{ type: "thinking", thinking: `${end} RACIOCINIO_INTERNO` }, { type: "text", text: "resposta" }]), claude);
    assert.ok(!out.includes("RACIOCINIO_INTERNO"), out);
    assert.deepEqual(JSON.parse(out).message.content, [{ type: "thinking", omitted: true }, { type: "text", text: "resposta" }]);
  });

  it("BEGIN numa chave JSON (ex.: argumentos MCP) redige os valores seguintes", () => {
    const event = { type: "item.completed", item: { type: "mcp_tool_call", arguments: { [begin]: "MIIEsecretbody", tail: end, depois: "público" } } };
    for (const out of [redact(JSON.stringify(event)), createStreamRedactor()(JSON.stringify(event))]) {
      assert.ok(!out.includes("MIIEsecretbody"), out);
      assert.deepEqual(JSON.parse(out).item.arguments, { "<redacted>": "<redacted>", tail: "<redacted>", depois: "público" });
    }
  });

  it("redige 1,25 MiB linearmente, inclusive múltiplos blocos na mesma linha", () => {
    const block = `${begin}\n${"a".repeat(50)}\n${end}\n`;
    const text = block.repeat(Math.ceil(1.25 * 1024 * 1024 / block.length));
    const stream = createStreamRedactor();
    const started = cpuMs();
    const output = stream(JSON.stringify({ text }));
    const elapsed = cpuMs() - started;
    assert.ok(!output.includes(begin) && !output.includes(end) && !output.includes("a".repeat(50)));
    assert.ok(elapsed < 1000, `redação de ${text.length} bytes levou ${elapsed.toFixed(1)} ms`);
    assert.equal(stream("público"), "público");
  });
});

describe("credenciais em cabeçalho, variável, token e URL", () => {
  // Valores falsos. Cada caso passa pelas três entradas do redator, inclusive como texto puro no stream.
  const outputs = (text: string): string[] => [
    redact(text),
    redactDeep({ text }).text,
    (JSON.parse(createStreamRedactor()(JSON.stringify({ text }))) as { text: string }).text,
    createStreamRedactor()(`log ${text}`).slice(4),
  ];
  const cases: Array<[string, string]> = [
    ["Authorization: Basic ZmFrZXVzZXI6ZmFrZXBhc3M=", "Authorization: Basic <redacted>"],
    ["curl -H 'Authorization: Basic ZmFrZTpmYWtl' x", "curl -H 'Authorization: Basic <redacted>' x"],
    ["headers.set('Authorization', 'Basic ZmFrZTpmYWtl')", "headers.set('Authorization', 'Basic <redacted>')"],
    ["AWS_SECRET_ACCESS_KEY=FAKEfake/FAKE+fake1234", "AWS_SECRET_ACCESS_KEY=<redacted>"],
    ["SECRET_KEY=fakefakefake", "SECRET_KEY=<redacted>"],
    ["token=FAKEFAKEFAKE12345678", "token=<redacted>"],
    ["GITLAB_TOKEN=fakefakefake fim", "GITLAB_TOKEN=<redacted> fim"],
    ["token: FAKEFAKEFAKE12345678", "token: <redacted>"],
    ["sessionToken = fake-fake-1234==", "sessionToken = <redacted>"],
    ['"token":"FAKEFAKEFAKE12345678"', '"token":"<redacted>"'],
    ['"token": "fake fake"', '"token": "<redacted>"'],
    ["{\\\"token\\\":\\\"FAKEFAKE1234\\\"}", "{\\\"token\\\":\\\"<redacted>\\\"}"],
    ["postgres://user:FAKEPASS123@host/db", "postgres://user:<redacted>@host/db"],
    ["postgres://o'connor:FAKEPASS@host/db e postgres://user:p'ass@host/db", "postgres://o'connor:<redacted>@host/db e postgres://user:<redacted>@host/db"],
    ["['postgres://user:FAKEPASS@host/db', 'a@b']", "['postgres://user:<redacted>@host/db', 'a@b']"],
    ["smtp://eu@exemplo.com:FAKEPASS@smtp.exemplo.com:587", "smtp://eu@exemplo.com:<redacted>@smtp.exemplo.com:587"],
    ["token: abcdefghijklmnopqrstuvwxyzABCA==", "token: <redacted>"],
    ["token: abcdefghijklmnopqrstuvwxyzABCDEF.", "token: <redacted>"],
    ["token: 123456789:AAfake-FAKE_fake", "token: <redacted>"],
    ["token: fa!ke$1@fake fim", "token: <redacted> fim"],
    ["token= 123456", "token= <redacted>"],
    ["token=$2b$10$fakefakefake", "token=<redacted>"],
    ["token={fake1234", "token=<redacted>"],
    ["https://api.test/?token=abc123&mode=debug#fim", "https://api.test/?token=<redacted>"],
    ["https://api.test/?a=1&api_key=abc,defghij&input_tokens=120", "https://api.test/?a=1&api_key=<redacted>"],
    ["https://api.test/#access_token=abc123&expires=60", "https://api.test/#access_token=<redacted>"],
    ["token=abc12345&input_tokens=120", "token=<redacted>"],
    ["Authorization: ApiKey fakefake12", "Authorization: <redacted> <redacted>"],
    ["Authorization: Token fakefake12", "Authorization: Token <redacted>"],
    ["`Authorization: Basic ZmFrZTpmYWtl`", "`Authorization: Basic <redacted>`"],
    ["Basic ZmFrZTpmYWtl", "Basic <redacted>"],
    ["postgres://u:abc123&token=fakefake@db.local/data", "postgres://u:<redacted>"],
    ["token: abcdefghijklmnopqrstuvwxyz!", "token: <redacted>"],
    ["token: abcdefghijklmnopqrstuvwxyz==!", "token: <redacted>"],
    ["DEPLOY_TOKEN=foo&barabcd", "DEPLOY_TOKEN=<redacted>"],
    ["DEPLOY_TOKEN=fakefake&barabcd fim", "DEPLOY_TOKEN=<redacted> fim"],
    ["token=ler();token=fake1234", "token=ler();token=<redacted>"],
    ["DEPLOY_TOKEN=Abc(9x-Yz!2v", "DEPLOY_TOKEN=<redacted>"],
    ["DEPLOY_TOKEN=hunter(2pass99)", "DEPLOY_TOKEN=<redacted>"],
    ["token=hunter(2pass99", "token=<redacted>"],
    ["token=Abc(9x-Yz2v)", "token=<redacted>"],
    ["token=Abc[9x-Yz2v]", "token=<redacted>"],
    ["token=hunter(2pass)99", "token=<redacted>"],
    ["token: hunter2(x9-", "token: <redacted>"],
    ["https://u:p@a.test/?token=abc,defghij&input_tokens=120", "https://u:<redacted>@a.test/?token=<redacted>"],
    ["<https://a.test/?token=abc123>", "<https://a.test/?token=<redacted>"],
    ["GET /cb?token=ab123 HTTP/1.1", "GET /cb?token=<redacted> HTTP/1.1"],
    ["/cb?api_key=abc,defghij&x=1", "/cb?api_key=<redacted>"],
    ["export DB_PASSWORD='pB4\\Fs930!aJ6\\'", "export DB_PASSWORD='<redacted>'"],
    ["fetch(\"https://a.test/login?password=7>g4Fx923!&mode=1\")", "fetch(\"https://a.test/login?password=<redacted>\")"],
    ['curl --data "token=7755" https://a.test/verify', 'curl --data "token=<redacted>" https://a.test/verify'],
    ["Set-Cookie: token=8274; Secure; HttpOnly", "Set-Cookie: token=<redacted>; Secure; HttpOnly"],
    ["id=42|token=abc123|input_tokens=555|url=https://a.test/v1", "id=42|token=<redacted>"],
    ["DEPLOY_TOKEN=abc|def123", "DEPLOY_TOKEN=<redacted>"],
    ["GET /login?password=Fake123&otp=482915&a=1 HTTP/1.1", "GET /login?password=<redacted> HTTP/1.1"],
    ["https://a.test/?api_key=fake1234&user=alice&passwd=S3nhaFalsa", "https://a.test/?api_key=<redacted>"],
    ["curl -d 'token=KHQWX' https://a.test/verify", "curl -d 'token=<redacted>' https://a.test/verify"],
    ['log: {"Authorization":"Digest username=\\"fake\\"","url":"https://a.test/","input_tokens":411}', 'log: {"Authorization":"<redacted>","url":"https://a.test/","input_tokens":411}'],
    ["curl https://a.test/login?password='my password123'", "curl https://a.test/login?password=<redacted>'"],
    ["curl -d token=KHQWX https://a.test/verify", "curl -d token=<redacted> https://a.test/verify"],
    ["Set-Cookie: token=KHQWX; Path=/; HttpOnly", "Set-Cookie: token=<redacted>; Path=/; HttpOnly"],
    [String.raw`export DATABASE_URL="postgres://alice:pa\$sw0rd@db.test/app"`, 'export DATABASE_URL="postgres://alice:<redacted>@db.test/app"'],
    ["INPUT_TOKEN=48291345", "INPUT_TOKEN=<redacted>"],
    ["user_input_token=48291345", "user_input_token=<redacted>"],
    ["GET /a?api_key=fake1234&session_id=6f9516050a24eac5&mode=debug HTTP/1.1", "GET /a?api_key=<redacted> HTTP/1.1"],
    ["authorization: Basic ZmFrZTpmYWtl input_token=120", "authorization: Basic <redacted> input_token=120"],
    ["DEPLOY_TOKEN=fake1234;input_token=120", "DEPLOY_TOKEN=<redacted>"],
    ["curl https://a.test/?passwd='minha senha'", "curl https://a.test/?passwd=<redacted>'"],
    ["curl https://a.test/?api_key=fake1234&otp='12 34'", "curl https://a.test/?api_key=<redacted>'"],
    ["psql 'postgresql://app:2026&Prod=west@db.test:5432/main'", "psql 'postgresql://app:<redacted>@db.test:5432/main'"],
    ["curl --data-urlencode 'token=T3mp(2026)' https://a.test/v", "curl --data-urlencode 'token=<redacted>' https://a.test/v"],
    ["token=abc123|input_tokens:411|url:https://a.test/v1", "token=<redacted>"],
    ["Authorization: Digest realm=\"A | b=B\", response=\"fake12\" | input_tokens=4", "Authorization: <redacted> <redacted>"],
    ['Authorization: Digest realm="A | b=B, response=fake12', "Authorization: <redacted> <redacted>"],
    ["https://ana.silva:2026,FAKE@db.test", "https://ana.silva:<redacted>@db.test"],
    ["curl 'https://ana.silva:2026,FAKE@db.test' -v", "curl 'https://ana.silva:<redacted>@db.test' -v"],
    ["git clone https://ana.silva:2026|FAKE@db.test x", "git clone https://ana.silva:<redacted>@db.test x"],
    ["https://ana.silva:2026,FAKE@db.test/path", "https://ana.silva:<redacted>@db.test/path"],
    ["token=abc|FAKEFAKE==", "token=<redacted>"],
    ["DEPLOY_TOKEN=abc|FAKE:FAKE", "DEPLOY_TOKEN=<redacted>"],
    ["Authorization: Digest a=b|response=FAKE", "Authorization: <redacted> <redacted>"],
    ["curl -d 'user=ana&token=T3mp(2026)' https://a.test/v", "curl -d 'user=ana&token=<redacted>' https://a.test/v"],
    ["Cookie: theme=dark; token=T3mp(2026); lang=pt", "Cookie: theme=dark; token=<redacted>; lang=pt"],
    ["Authorization: Digest a=fake | input_tokens = 411", "Authorization: <redacted> <redacted>"],
    ["token=abc123,request_url:https://a.test/v1", "token=<redacted>"],
    ["token=abc123,input_tokens=\"411\"", "token=<redacted>\"<redacted>\""],
    ["DEPLOY_TOKEN=abc123,sessionToken: fake987654321", "DEPLOY_TOKEN=<redacted> <redacted>"],
    ["password=abc12345|sessionToken: fake987654321", "password=<redacted> <redacted>"],
    ["url=https://host:8443|token=abc@fake", "url=https://host:<redacted>"],
    ["url=https://host:8443|api_key=abc1234@fake", "url=https://host:<redacted>"],
    ["DEPLOY_TOKEN=abc|token:123", "DEPLOY_TOKEN=<redacted>"],
    ["token=abc|input_tokens:12fake", "token=<redacted>"],
    ["https://deploy:48213,user=FAKE@git.internal", "https://deploy:<redacted>@git.internal"],
    ["https://deploy:48213|user=FAKE@git.internal", "https://deploy:<redacted>@git.internal"],
    ["Authorization: Digest a=b | response = FAKE", "Authorization: <redacted> <redacted>"],
    ["access_token: Abc123&FAKE789", "access_token: <redacted>"],
    ["refresh_token = Abc123>FAKE789", "refresh_token = <redacted>"],
    ["token: https://a.test/v1?x=1&sig=fake9876", "token: <redacted>"],
    ["url=https://host:8443|sessionToken=abc@fake", "url=https://host:<redacted>"],
    ["https://deploy:48213|password=abc,FAKE@git.internal", "https://deploy:<redacted>@git.internal"],
    ["token=abc123,sessionToken: \"fake987654", "token=<redacted> \"<redacted>"],
    ["token=abc123,sessionToken: `fake987654`", "token=<redacted> `<redacted>`"],
    ["curl -d token==abc123fake", "curl -d token=<redacted>"],
    ["Cookie: token=>abc123fake", "Cookie: token=<redacted>"],
    ["user=ana&&token=T3mp(2026)", "user=ana&&token=<redacted>"],
    ["url=https://a.test:8443|email=ana@b.test", "url=https://a.test:<redacted>@b.test"], // ambíguo: esconde
    ["https://a.test/?input_token=1234.FAKE", "https://a.test/?input_token=<redacted>"],
    [`curl -d 'token=$TOKEN&notes=${"n".repeat(200)}&sessionToken=FAKEFAKE'`, "curl -d 'token=<redacted>'"],
    ["export DB_PASSWORD='my pass'FAKE123 x", "export DB_PASSWORD='<redacted>'<redacted> x"],
    ["export DB_PASSWORD='my pass'\"FAKE 123\"'x y' fim", "export DB_PASSWORD='<redacted>'<redacted> fim"],
    ["token=alpha&", "token=<redacted>"],
    ["token=alpha|", "token=<redacted>"],
    ["GET /cb?sig=<redacted>&code=FAKEcode1234567890 HTTP/1.1", "GET /cb?sig=<redacted> HTTP/1.1"],
    ["https://a.test/?api_key=123456&password= FAKE999", "https://a.test/?api_key=<redacted> <redacted>"],
    ["api_key=123456&password =\nFAKE999", "api_key=<redacted> =\n<redacted>"],
    [`Cookie: k=${"a".repeat(600)}; token=T3mp(2026); lang=pt`, `Cookie: k=${"a".repeat(600)}; token=<redacted>; lang=pt`],
    [`Cookie: k=${"a".repeat(600)}; token=abc; lang=pt`, `Cookie: k=${"a".repeat(600)}; token=<redacted>; lang=pt`],
    ["curl -d token=\\!FAKE12345 https://a.test", "curl -d token=<redacted> https://a.test"],
    ["export token=ab\\$FAKE12345 x", "export token=<redacted> x"],
    ["GET /cb?x=<redacted>&code=FAKEcode1234567890 HTTP/1.1", "GET /cb?x=<redacted> HTTP/1.1"],
    ["export DB_PASSWORD='a b'FAKE1'FAKE2 x", "export DB_PASSWORD='<redacted>'<redacted> x"],
    ["sessionToken:FAKE123)FAKE456/FAKE789 x", "sessionToken:<redacted> x"],
    ["f(token: FAKE1234)", "f(token: <redacted>)"],
    ["postgres://input_token:12345678;FAKE@host/db", "postgres://input_token:<redacted>"],
    ["export token=t7FAKE[2026]", "export token=<redacted>"],
    ['export token=abc\\"FAKE123', "export token=<redacted>"],
    ["export token=\\\\FAKEfake", "export token=<redacted>"],
    ['log {\\"cmd\\":\\"token=abc123\\",\\"n\\":1}', 'log {\\"cmd\\":\\"token=<redacted>\\",\\"n\\":1}'],
    ["token = FAKEQ[FAKE1&token=FAKE2777777] x", "token = <redacted> x"],
    ["input_token='123 FAKE123'", "input_token='<redacted>'"],
    ["GET /cb?input_token=1234,FAKE123 HTTP/1.1", "GET /cb?input_token=<redacted> HTTP/1.1"],
    ['input_token="123456,abcFAKE"', 'input_token="<redacted>"'],
    ['"input_token": "1234 FAKEsecret"', '"input_token": "<redacted>"'],
    ["input_token=1234;FAKEsecret x", "input_token=<redacted> x"],
    ["export DB_PASSWORD='my pass':FAKE123", "export DB_PASSWORD='<redacted>'<redacted>"],
    ["refresh_token=T3mp(2026),FAKE123", "refresh_token=<redacted>"],
    ["export APP_TOKEN=None", "export APP_TOKEN=<redacted>"],
    ["curl -d token=false", "curl -d token=<redacted>"],
    ["Cookie: token=false; Path=/", "Cookie: token=<redacted>; Path=/"],
    ['{"command":"curl","args":["-d","token=T3mp(2026)"]}', '{"command":"curl","args":["-d","token=<redacted>"]}'],
    ["curl -d 'token=abc'\\''FAKE12345' x", "curl -d 'token=<redacted>'<redacted> x"],
    ["curl -d 'token=abc'\\''FAKE 12345' x", "curl -d 'token=<redacted>'<redacted> x"],
    ['export token=abc\\",FAKEsecret x', "export token=<redacted> x"],
    ["export token=abc\\ FAKEsecret x", "export token=<redacted> x"],
    ["export A=1 token=t7FAKE[2026] x", "export A=1 token=<redacted> x"],
    ["env -i A='x y' token=FAKE(2026) B_token=FAKE(1) cmd", "env -i A='x y' token=<redacted> B_token=<redacted> cmd"],
    ['export "token=T3mp(2026)"', 'export "token=<redacted>"'],
    ["env 'token=FAKE[2026]' cmd", "env 'token=<redacted>' cmd"],
    ['export "A=1" token=FAKE[1] x', 'export "A=1" token=<redacted> x'],
    ['curl -H "Authorization: Basic "ZmFrZTpmYWtl https://a.test', 'curl -H "Authorization: Basic "<redacted> https://a.test'],
    ['psql postgres://user:"p&ssFAKE"@host/db', "psql postgres://user:<redacted>@host/db"],
    ["psql postgres://user:'p&ssFAKE'x@host/db", "psql postgres://user:<redacted>@host/db"],
    ['{"a":"http://h:80","b":"x@y"}', '{"a":"http://h:80","b":"x@y"}'],
    ['psql postgres://user:"minha FAKE"@host/db', "psql postgres://user:<redacted>@host/db"],
    ['psql postgres://user:ab"c FAKE"\'d FAKE\'e@host/db', "psql postgres://user:<redacted>@host/db"],
    ["export token=KHQWX", "export token=<redacted>"],
    ["token=KHQWX", "token=<redacted>"],
    ["curl --data-urlencode 'token=abc,defghij' https://a.test/v", "curl --data-urlencode 'token=<redacted>' https://a.test/v"],
    ["Authorization: Digest username=fake | input_tokens=411 | url=https://a.test/s", "Authorization: <redacted> <redacted>"],
    ["DEPLOY_TOKEN=12345", "DEPLOY_TOKEN=<redacted>"],
    ["mode=on&token=abc", "mode=on&token=<redacted>"],
    ["token=12345&mode=debug", "token=<redacted>"],
    ["https://a.test/?token=abc123&mode=", "https://a.test/?token=<redacted>"],
    ["https://a.test/?token=1&filter[active]=true", "https://a.test/?token=<redacted>"],
    ["https://a.test/?token=abc'FAKE123&mode=debug", "https://a.test/?token=<redacted>"],
    ["fetch('https://a.test/?token=abc123', 'b')", "fetch('https://a.test/?token=<redacted>', 'b')"],
    ["https:\\/\\/a.test\\/?token=abc123&x=1", "https:\\/\\/a.test\\/?token=<redacted>"],
    ["true&&DB_PASSWORD=abc123#FAKE123 printenv", "true&&DB_PASSWORD=<redacted> printenv"],
    ["Cookie: token=abc'FAKE123; mode=dark", "Cookie: token=<redacted>; mode=dark"],
    ["'token=abc123' fim", "'token=<redacted>' fim"],
    ["const db = 'postgres://user:abc\\'FAKE123@host/db';", "const db = 'postgres://user:<redacted>@host/db';"],
    ["redis://:fake@host:6379 e https://u:fa@ke@h/x", "redis://:<redacted>@host:6379 e https://u:<redacted>@h/x"],
  ];
  for (const [text, expected] of cases) {
    it(`redige ${text}`, () => {
      for (const out of outputs(text)) assert.equal(out, expected);
      for (const out of outputs(expected)) assert.equal(out, expected, "redigir de novo não muda nada");
    });
  }

  it("redige o valor de chaves token e access key em objetos", () => {
    const value = { token: "fake", authToken: "fake", AWS_SECRET_ACCESS_KEY: "fake", fim: 1 };
    const expected = { token: "<redacted>", authToken: "<redacted>", AWS_SECRET_ACCESS_KEY: "<redacted>", fim: 1 };
    assert.deepEqual(redactDeep(value), expected);
    assert.deepEqual(JSON.parse(createStreamRedactor()(JSON.stringify(value))), expected);
  });

  it("Digest e AWS4: os parâmetros do cabeçalho saem inteiros", () => {
    for (const text of ['Authorization: Digest username="fake", response="fakefake"', "Authorization: AWS4-HMAC-SHA256 Credential=fake/x, Signature=fakefake"]) {
      for (const out of outputs(text)) assert.doesNotMatch(out, /fake/, out);
    }
    // Aspas internas ambíguas: escapada, sequência '\'' do shell e aspas sem escape.
    for (const header of [
      String.raw`'Authorization: Digest username=\'fake\', response=\'fake12\''`,
      String.raw`'Authorization: Digest username='\''fake'\'', response='\''fake12'\'''`,
      `"Authorization: Digest username="fake", realm="", response="fake12""`,
      `'Authorization: Digest username='fake', response='fake12''`,
      `Authorization="Digest username="fake", response="fake12""`,
      String.raw`Authorization='Digest username='\''fake'\'', response='\''fake12'\'''`,
    ]) {
      for (const out of outputs(`curl -H ${header} https://a.test/status`)) assert.doesNotMatch(out, /fake/, out);
    }
    for (const q of ["'", '"']) {
      const inner = q === '"' ? '\\"' : '"';
      for (const out of outputs(`curl -H ${q}Authorization: Digest username=${inner}fake${inner}, response=${inner}fake12${inner}${q} https://a.test/status`)) {
        assert.doesNotMatch(out, /fake/);
        assert.match(out, / https:\/\/a\.test\/status$/);
      }
    }
  });

  it("cabeçalho em lista, em par e com barra escapada no JSON de dentro", () => {
    const aws = `abcd/${"A".repeat(35)}`;
    const value = {
      Authorization: ["Basic ZmFrZTpmYWtl"], headers: [["Authorization", "Basic ZmFrZTpmYWtl"]], har: { name: "Authorization", value: "Basic ZmFrZTpmYWtl" },
      inner: JSON.stringify({ env: `AWS_SECRET_ACCESS_KEY=${aws}`, url: "postgres://user:FAKEPASS@host/db" }).replaceAll("/", "\\/"),
      solto: `log: AWS_SECRET_ACCESS_KEY=${aws} postgres://user:FAKEPASS@host/db`.replaceAll("/", "\\/"),
    };
    const event = JSON.stringify({ type: "item.completed", item: { type: "mcp_tool_call", arguments: value } });
    for (const out of [JSON.stringify(redactDeep(value)), redact(JSON.stringify(value)), sanitizeEventLine("codex", event, createStreamRedactor())]) {
      assert.doesNotMatch(out, /ZmFrZTpmYWtl|FAKEPASS|AAAAA/, out);
      JSON.parse(out);
    }
  });

  it("redact() em texto JSON continua válido, preserva os vizinhos e só reescreve o que mudou", () => {
    assert.equal(redact('{"text":"token=","input_tokens":12}'), '{"text":"token=","input_tokens":12}');
    assert.equal(redact('{"text":"password=","input_tokens":12}'), '{"text":"password=","input_tokens":12}');
    assert.equal(redact('{"token":12345678,"fim":1}'), '{"token":"<redacted>","fim":1}');
    assert.equal(redact('["Authorization","Token fakefake","Host","a.test"]'), '["Authorization","<redacted>","Host","a.test"]');
    assert.equal(redact('{"name":"Proxy-Authorization","value":"Token fakefake","id":"x"}'), '{"name":"Proxy-Authorization","value":"<redacted>","id":"x"}');
    assert.equal(redact('{"Authorization":["Token fake","ApiKey fake"],"b":["c"]}'), '{"Authorization":["<redacted>","<redacted>"],"b":["c"]}');
    assert.equal(redact('{"token":"fakefake","token":null}'), '{"token":"<redacted>","token":null}');
    assert.equal(redact('{ "id": 9007199254740993, "token" : "fakefake" }'), '{ "id": 9007199254740993, "token" : "<redacted>" }');
    assert.equal(redact('"Authorization: Digest username=fake1234"'), '"Authorization: <redacted> <redacted>"');
    assert.equal(redact(`${"[".repeat(10_000)}{"token":12345678}${"]".repeat(10_000)}`), `${"[".repeat(10_000)}{"token":"<redacted>"}${"]".repeat(10_000)}`);
    assert.doesNotMatch(redact('log: {"Authorization":["Basic YWI\\/OkZBS0V0ZXN0aW5nMTIzNA=="]}'), /ZBS0V/);
    for (const header of ['{"value":"Token FAKEFAKE","name":"Authorization"}', '{"name":"Authorization","type":"text","value":"ApiKey FAKEFAKE"}']) assert.doesNotMatch(redact(header), /FAKEFAKE/);
    for (const raw of ["Custom fake-FAKEFAKE", "fakefakefakefakefake1"]) assert.deepEqual(redactDeep(["authorization", raw]), ["authorization", "<redacted>"]);
    const flat = ["Access-Control-Allow-Headers", "Authorization", "Authorization", "Token FAKEFAKE"];
    assert.deepEqual(redactDeep(flat), [...flat.slice(0, 3), "<redacted>"]);
    assert.deepEqual(redactDeep({ scope: ["authorization", "src"] }), { scope: ["authorization", "src"] });
    assert.deepEqual(redactDeep(["-d", '"token=T3mp(2026)"']), ["-d", '"token=<redacted>"']);
    assert.deepEqual(redactDeep({ password: ["fake", 123456, [7]], input_token: [5], fim: 1 }), { password: ["<redacted>", "<redacted>", ["<redacted>"]], input_token: [5], fim: 1 });
    // Corpo JSON depois de -d: continua lido como JSON.
    assert.deepEqual(redactDeep(["-d", '{"password":12345}']), ["-d", '{"password":"<redacted>"}']);
    assert.deepEqual(JSON.parse(createStreamRedactor()(JSON.stringify(["--data", '{"Authorization":["Token fakefake"]}']))), ["--data", '{"Authorization":["<redacted>"]}']);
    const spaced = '{ "n": 12345678901234567890, "a": "b" }';
    assert.equal(redact(spaced), spaced);
    assert.equal(redact(`${"[".repeat(100_000)}token=FAKEFAKE1234`).includes("FAKEFAKE"), false);
    assert.equal(redact(`${"[".repeat(100_000)}"token=FAKEFAKE1234"${"]".repeat(100_000)}`).includes("FAKEFAKE"), false);
  });

  it("não apaga contagem de uso, URL sem senha nem código comum", () => {
    for (const text of [
      '"input_tokens": 1234567890', "max_tokens=4096", "total_tokens: 123456789", "token_limit=1234567890", "input_token=120", "input_token=120/4096", "token=null", `env "node" -e 'const token=lexer.next();'`, "{input_token=120,output_token=54}", "input_token=5;output_token=7|url=https://a.test/v1", "https://a.test/?input_token=120#uso", '{"text":"input_token=120"}', `https://api.test/usage?input_token=120&text=${"x".repeat(400)}`, "if (ready&&token===expected) doSomething();", "if (ready&&token==expected) x();", "const token=next;", "Usage(input_token=120, output_token=54)", "https://a.test/cost?input_token=120&output_token=54", 'log: "input_token":"120", x', "total_token: 1234567", "output_token=54&x=1", "https://a.test/?shipping=1&mapping=2",
      "https://exemplo.com:8080/a?b=c@d", "http://localhost:3000/@escopo/pacote", "ssh://git@exemplo.com:22/repo", "https://user@exemplo.com/x", "postgres://host:5432/db",
      "const token = lexer.next();", "token: string;", "token = decodeBase64(valor)", 'if (token === "user") {', "tokens.map((token) => token.length)", "token=$TOKEN", "token=${{ secrets.X }}", "token=${API_TOKEN}", "token=$(gerar)", "https://a.test/?token=$TOKEN&x=1", "if (token == null)", "token => token.length2", "if(token===token2)", "if(token===123456) return true;", "const token=lexer.next();", "token==token2", "for(let token=tokens[i];token;token=tokens[++i]){emit(token)}", "const token=tokens[i];", "token=tokens[i+1];", "token=f(g(x, y), 3);", "token=soma(a + b)", "token = decodeBase64(a + b)", "token=ler('x')", "const token=read(input, 3);", "token: request.headers.authorization", "fetch('http://host:80')",
      "Basic authentication", "Authorization: Basic",
    ]) {
      for (const out of outputs(text)) assert.equal(out, text);
    }
    const usage = { cache_read_input_token: 1024, output_token: "54", input_token: 120, total_token: 174, input_tokens: 1234, max_tokens: 4096, usage: { cache_read_input_tokens: 987654321, tokens: 12 } };
    assert.deepEqual(redactDeep(usage), usage);
    assert.deepEqual(JSON.parse(createStreamRedactor()(JSON.stringify(usage))), usage);
  });

  it("entrada hostil de 1 MB não trava o redator", () => {
    for (const piece of ["token=", "token:1", "token = a1", "://a:", "a://b:c", "authorization: Basic ", "token   ", "token:1(", "?token=", "Basic a", "authorization: Digest ", "'a://", "token: a/", "token=\\/", "/a", "/a?", "/a?token=1&", "token=a'b", "token=a&", "token=a;", "token = a(", "token=a(b", "token=a(a, ", "token=a(a.", "?a&token=", "TOKEN=", "https://a?token=1&", "'https://a:b\\'"]) {
      const text = piece.repeat(Math.ceil(1024 * 1024 / piece.length)) + "(";
      const started = cpuMs();
      redact(text);
      const elapsed = cpuMs() - started;
      assert.ok(elapsed < 2000, `${piece}: ${elapsed.toFixed(0)} ms`);
    }
    // Aspa que não fecha depois de export: já foi exponencial.
    for (const text of [`export "${"a".repeat(200_000)}`, 'export "A=a'.repeat(20_000), `export "A=${"\\\\a".repeat(50_000)}`]) {
      const from = cpuMs();
      redact(text);
      assert.ok(cpuMs() - from < 2000);
    }
    // Aspa seguida de muitos espaços no cabeçalho: já foi quadrático.
    const start = cpuMs();
    redact(`'Authorization: Digest '${" ".repeat(200_000)}`);
    for (const option of ["--data", "--form"]) redact(option + "a".repeat(1024 * 1024));
    redact(`Cookie: ${"token=ler(x); ".repeat(80_000)}`);
    assert.ok(cpuMs() - start < 2000);
    assert.equal(redact(`password="${"\\\\$".repeat(4 * 1024 * 1024)}"`).length < 100, true);
    // Laço por caractere estouraria a pilha do motor de regex neste tamanho.
    for (const open of ["'Authorization: Digest ", "postgres://u:", "token=", 'password="']) assert.ok(redact(`${open}${"fake".repeat(2 * 1024 * 1024)}@`).length < 100);
  });
});

describe("eventos do gemini", () => {
  it("text_delta vira só o tamanho: uma chave partida entre eventos nunca fica recuperável no log", () => {
    const step = (text_delta: string, state = "ACTIVE") => JSON.stringify({ event: "step_update", step_update: { conversation_id: "c", step_index: 1, state, step_type: "agent_response", text_delta } });
    const parts = ["sk-ant-api03-", "AAAABBBBCCCC", "DDDDEEEEFFFF"];
    const logged = parts.map((p) => sanitizeEventLine("gemini", step(p)));
    for (const [i, line] of logged.entries()) {
      const ev = JSON.parse(line);
      assert.deepEqual(ev.step_update.text_delta, { omitted: true, chars: parts[i]!.length });
      assert.equal(ev.step_update.state, "ACTIVE");
    }
    assert.doesNotMatch(logged.join("\n"), /sk-ant|AAAABBBB|DDDDEEEE/);
  });
  it("campo renomeado pelo redator não carrega a fatia de texto", () => {
    const line = JSON.stringify({ event: "step_update", step_update: { conversation_id: "c", step_index: 2, state: "ACTIVE", step_type: "agent_response", text_delta: "PEDACO-SECRETO" } });
    // Redator hostil: troca o nome do campo (como faria um segredo de ambiente igual a "text_delta").
    const renamer = (l: string) => l.replaceAll("text_delta", "<redacted>").replaceAll("step_update", "<redacted2>");
    const out = sanitizeEventLine("gemini", line, renamer);
    assert.doesNotMatch(out, /PEDACO-SECRETO/);
    // step_update renomeado no evento redigido: nenhum metadado sobrevive, só a medida da fatia.
    assert.deepEqual(JSON.parse(out), { event: "step_update", step_update: { step_type: "<redacted>", text_delta: { omitted: true, chars: 14 } } });
  });
  it("metadado mascarado pelo redator não volta para o log", () => {
    const line = JSON.stringify({ event: "step_update", step_update: { step_index: 1, state: "ACTIVE", step_type: "agent_response", text_delta: "x" } });
    const out = sanitizeEventLine("gemini", line, (l) => l.replaceAll("agent_response", "<redacted>"));
    assert.doesNotMatch(out, /agent_response/);
    assert.equal(JSON.parse(out).step_update.step_type, "<redacted>", "classificação perdida vira lacuna explícita");
  });
  it("bloco de chave privada aberto entre eventos do gemini mantém o marcador de evento redigido", () => {
    const stream = createStreamRedactor();
    const first = JSON.stringify({ event: "step_update", step_update: { step_index: 1, state: "ACTIVE", step_type: "agent_response", text_delta: "-----BEGIN PRIVATE KEY-----\nMIIE" } });
    const second = JSON.stringify({ event: "step_update", step_update: { step_index: 1, state: "ACTIVE", step_type: "agent_response", text_delta: "abcdefgh" } });
    sanitizeEventLine("gemini", first, stream);
    const out = sanitizeEventLine("gemini", second, stream);
    assert.ok(/"redacted"/.test(out), out);
    assert.doesNotMatch(out, /abcdefgh/);
  });
  it("campo 'redacted' vindo do próprio evento não faz copiar a linha redigida", () => {
    const line = JSON.stringify({ event: "step_update", redacted: "x", step_update: { step_index: 1, state: "ACTIVE", step_type: "agent_response", text_delta: "FATIA-PRIVADA" } });
    const out = sanitizeEventLine("gemini", line, (l) => l.replaceAll("step_update", "renomeado"));
    assert.doesNotMatch(out, /FATIA-PRIVADA/);
  });
});

it("segredo só de dígitos no ambiente sai do JSON sem invalidá-lo", () => {
  const code = `import(${JSON.stringify(new URL("../src/redact.js", import.meta.url).href)}).then(({ redact, createStreamRedactor }) => {
    const text = '{"id":12345678,"note":"x 12345678","n":123456789}';
    console.log(JSON.stringify([redact(text), createStreamRedactor()(text)].map((out) => JSON.parse(out))));
  })`;
  const { stdout } = spawnSync(process.execPath, ["-e", code], { env: { ...process.env, DEMO_TOKEN: "12345678" }, encoding: "utf8" });
  const safe = { id: "<redacted:env>", note: "x <redacted:env>", n: 123456789 };
  assert.deepEqual(JSON.parse(stdout), [safe, safe]);
});
