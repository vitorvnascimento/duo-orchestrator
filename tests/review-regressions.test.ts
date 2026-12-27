// Regressões da revisão de código de 22/12/2026: um teste por falha confirmada. CLIs de IA simuladas.
import { strict as assert } from "node:assert";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { discover } from "../src/adapters/catalog.js";
import { isPidAlive } from "../src/adapters/process.js";
import { parseArgs } from "../src/cli/args.js";
import { loadConfig } from "../src/config.js";
import { captureState, diffAgainstSnapshot, diffStates, dirtyPaths, gitlinks, listFiles } from "../src/git.js";
import { acceptTask, applyTask, cancelRun } from "../src/orchestration/control.js";
import { delegate } from "../src/orchestration/delegate.js";
import { imageInfo } from "../src/orchestration/gemini-image.js";
import { observeTaskQuota, quotaBlock, quotaStates, saveQuota } from "../src/orchestration/quota.js";
import { childEnv, claudeSettingsConflicts } from "../src/permissions/auth.js";
import { createStreamRedactor, redact, redactDeep } from "../src/redact.js";
import { activeSlots, withAdmission } from "../src/state/slots.js";
import { Store, writeJsonAtomic } from "../src/state/store.js";
import type { Task } from "../src/state/types.js";
import { baseRequest, CAN_SYMLINK, makeSandbox, type Sandbox } from "./helpers.js";

let s: Sandbox;
const children: ReturnType<typeof spawn>[] = [];
afterEach(() => {
  for (const c of children.splice(0)) c.kill("SIGKILL");
  s?.cleanup();
});
const POSIX = process.platform !== "win32";
const APP_EDIT = JSON.stringify({ "src/app.ts": "export const app = 1;\nexport const nova = 2;\n" });
const accept = (code: string) => ({ criteria: ["verificado"], commands: [{ name: "aceite", argv: ["node", "-e", code] }] });
const run = (req: Record<string, unknown>, fake: Record<string, string> = {}) =>
  delegate({ cwd: s.root, requestPath: s.request(req), env: { ...s.env, ...fake }, authPaths: s.authPaths });
const task = (id: unknown): Task => new Store(s.root).findTask(String(id)) as Task;
const sleeper = () => { const c = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore", detached: POSIX }); children.push(c); return c; };
/** PID que já terminou: a ponte e o executor de uma tentativa que caiu. */
const deadPid = () => spawnSync(process.execPath, ["-e", ""]).pid;

/** Task gravada como a ponte a deixaria ao cair no meio da execução. */
async function crashed(pids: Task["pids"], isolation: "worktree" | "in-place" = "worktree"): Promise<Task> {
  const out = await run(baseRequest("claude", { isolation }), { FAKE_REPORT: JSON.stringify({ status: "blocked", blockedReason: "falta uma decisão de escopo" }) });
  const store = new Store(s.root), t = task(out.summary.taskId);
  assert.equal(t.state, "blocked", JSON.stringify(out.summary));
  t.state = "running";
  t.pids = pids;
  store.saveTask(t);
  return t;
}

/** Vaga como a ponte a deixa depois de registrar o executor. */
function slotFile(t: Task, childPid: number): void {
  mkdirSync(join(s.root, ".duo", "locks"), { recursive: true });
  writeJsonAtomic(join(s.root, ".duo", "locks", "slot-0.json"), { slot: 0, pid: t.pids.bridge, taskId: t.taskId, runId: t.runId, nonce: "a".repeat(32), startedAt: new Date().toISOString(), isolation: "worktree", kind: "implement", phase: "running", childPid, childStartedAt: new Date().toISOString() });
}

describe("cancelamento", () => {
  it("PID reaproveitado não é sinalizado e o cancelamento termina completo", { skip: process.platform !== "darwin" && "a hora de início do processo só é lida no macOS" }, async () => {
    s = makeSandbox();
    const other = sleeper();
    await once(other, "spawn");
    const old = new Date(Date.now() - 3_600_000).toISOString();
    const t = await crashed({ bridge: other.pid!, child: other.pid!, childStartedAt: old });
    t.history.push({ at: old, from: "approved", to: "running", reason: "teste" });
    new Store(s.root).saveTask(t);
    const r = await cancelRun(s.root, t.runId, 0, s.env);
    assert.equal(r.ok, true, r.message);
    await new Promise((r) => setTimeout(r, 500)); // um sinal entregue só aparece depois que o processo é recolhido
    assert.deepEqual([other.exitCode, other.signalCode], [null, null], "processo alheio segue vivo");
    assert.equal(task(t.taskId).state, "cancelled");
  });
  it("executor nosso continua sendo encerrado", async () => {
    s = makeSandbox();
    const ours = sleeper();
    await once(ours, "spawn");
    const t = await crashed({ bridge: deadPid()!, child: ours.pid!, childStartedAt: new Date(Date.now() + 1000).toISOString() });
    const gone = once(ours, "exit");
    await cancelRun(s.root, t.runId, 0, s.env);
    await gone;
  });
  it("executor registrado só na vaga (ponte caiu antes de gravar a task) é encerrado", async () => {
    s = makeSandbox();
    const ours = sleeper();
    await once(ours, "spawn");
    const t = await crashed({ bridge: deadPid()!, child: null });
    slotFile(t, ours.pid!);
    const gone = once(ours, "exit");
    await cancelRun(s.root, t.runId, 0, s.env);
    await gone;
    assert.equal(task(t.taskId).state, "cancelled");
  });
  it("executor só na vaga é encerrado mesmo com a task já fechada pelo status", async () => {
    s = makeSandbox();
    const ours = sleeper();
    await once(ours, "spawn");
    const t = await crashed({ bridge: deadPid()!, child: null });
    t.state = "failed";
    new Store(s.root).saveTask(t);
    slotFile(t, ours.pid!);
    const gone = once(ours, "exit");
    await cancelRun(s.root, t.runId, 0, s.env);
    await gone;
  });
  it("task que terminou normalmente não retoma o PID da vaga, que pode ser de outro processo", async () => {
    s = makeSandbox();
    const other = sleeper();
    await once(other, "spawn");
    const t = await crashed({ bridge: deadPid()!, child: null, childStartedAt: new Date().toISOString() });
    t.state = "failed";
    new Store(s.root).saveTask(t);
    slotFile(t, other.pid!);
    await cancelRun(s.root, t.runId, 0, s.env);
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(other.exitCode ?? other.signalCode, null);
  });
  it("hora de registro malformada não vale como prova: o cancelamento sai incompleto", async () => {
    s = makeSandbox();
    const other = sleeper();
    await once(other, "spawn");
    const t = await crashed({ bridge: deadPid()!, child: null, childStartedAt: "invalid" });
    slotFile(t, other.pid!);
    assert.equal((await cancelRun(s.root, t.runId, 0, s.env)).ok, false);
    assert.equal(other.exitCode ?? other.signalCode, null);
  });
  it("vaga de outra ponte: o processo não é sinalizado e o cancelamento sai incompleto", async () => {
    s = makeSandbox();
    const other = sleeper();
    await once(other, "spawn");
    const t = await crashed({ bridge: deadPid()!, child: null });
    slotFile({ ...t, pids: { ...t.pids, bridge: process.pid } }, other.pid!);
    const r = await cancelRun(s.root, t.runId, 0, s.env);
    assert.equal(r.ok, false, r.message);
    assert.equal(other.exitCode ?? other.signalCode, null);
    assert.equal(isPidAlive(other.pid!), true);
  });
  it("auditoria de outra ponte não libera a vaga de um executor vivo", async () => {
    s = makeSandbox();
    const other = sleeper();
    await once(other, "spawn");
    const t = await crashed({ bridge: process.pid, child: other.pid!, childExited: true });
    slotFile({ ...t, pids: { ...t.pids, bridge: deadPid()! } }, other.pid!);
    assert.equal(activeSlots(s.root).length, 1);
  });
  it("cancelado durante o aceite: nunca termina como succeeded", async () => {
    s = makeSandbox();
    const script = join(s.tmp, "cancela.mjs");
    writeFileSync(script, `import { Store } from ${JSON.stringify(new URL("../src/state/store.js", import.meta.url).href)};
const store = new Store(${JSON.stringify(s.root)});
for (const r of store.listRuns()) store.updateRun(r.runId, (fresh) => { fresh.cancelled = true; });
`);
    const out = await run(baseRequest("claude", { acceptance: accept(`import(${JSON.stringify(pathToFileURL(script).href)})`) }), { FAKE_WRITE: APP_EDIT });
    assert.equal(out.summary.state, "cancelled", JSON.stringify(out.summary));
  });
});

describe("retomada", () => {
  it("executor vivo registrado só na vaga impede um segundo executor na mesma worktree", async () => {
    s = makeSandbox();
    const alive = sleeper();
    await once(alive, "spawn");
    const bridge = deadPid()!;
    const t = await crashed({ bridge, child: null });
    slotFile(t, alive.pid!);
    const calls = s.execCalls().length;
    const resume = () => delegate({ cwd: s.root, resumeTaskId: t.taskId, env: { ...s.env, FAKE_WRITE: APP_EDIT }, authPaths: s.authPaths });
    const refused = await resume();
    assert.equal(refused.summary.state, "rejected");
    assert.match(String(refused.summary.error), /ainda ocupa a vaga de executor \(pid \d+\)/);
    assert.equal(s.execCalls().length, calls, "nenhum executor novo");
    const gone = once(alive, "exit");
    alive.kill("SIGKILL");
    await gone;
    const ok = await resume();
    assert.equal(ok.summary.state, "succeeded", JSON.stringify(ok.summary));
  });
});

it("vaga de executor cujo fim já foi visto não prende a retomada, mesmo com o PID em uso", async () => {
  s = makeSandbox();
  const other = sleeper();
  await once(other, "spawn");
  const t = await crashed({ bridge: deadPid()!, child: other.pid!, childExited: true });
  slotFile(t, other.pid!);
  const out = await delegate({ cwd: s.root, resumeTaskId: t.taskId, env: { ...s.env, FAKE_WRITE: APP_EDIT }, authPaths: s.authPaths });
  assert.equal(out.summary.state, "succeeded", JSON.stringify(out.summary));
});

describe("aceite", () => {
  it("comando que muda o bit de execução reprova", { skip: !POSIX && "modo de arquivo é POSIX" }, async () => {
    s = makeSandbox();
    const out = await run(baseRequest("claude", { isolation: "worktree", acceptance: accept('require("fs").chmodSync("src/app.ts",0o755)') }), { FAKE_WRITE: APP_EDIT });
    assert.equal(out.summary.state, "failed", JSON.stringify(out.summary));
  });
  for (const isolation of ["worktree", "in-place"] as const) it(`comando que altera arquivo já conferido reprova (${isolation})`, async () => {
    s = makeSandbox();
    const out = await run(baseRequest("claude", { isolation, acceptance: accept('require("fs").appendFileSync("src/app.ts","// formatado\\n")') }), { FAKE_WRITE: APP_EDIT });
    assert.equal(out.summary.state, "failed", JSON.stringify(out.summary));
    assert.match(String(out.summary.outcome), /aceite alterou arquivos já conferidos \(src\/app\.ts\)/);
  });
  it("arquivo criado fora do patch só vira aviso", async () => {
    s = makeSandbox();
    const out = await run(baseRequest("claude", { isolation: "worktree", acceptance: accept('require("fs").writeFileSync("relatorio.txt","ok")') }), { FAKE_WRITE: APP_EDIT });
    assert.equal(out.summary.state, "succeeded", JSON.stringify(out.summary));
    assert.match(JSON.stringify(out.summary.limitations), /não estão no patch: relatorio\.txt/);
  });
});

it("accept espera a trava do apply e não apaga a marca de aplicado", async () => {
  s = makeSandbox();
  const out = await run(baseRequest("claude", { isolation: "worktree" }), { FAKE_WRITE: APP_EDIT });
  const id = String(out.summary.taskId);
  assert.equal(withAdmission(s.root, () => { try { return acceptTask(s.root, id, true, "", s.env).ok; } catch (e) { return (e as Error).message.includes("aguardando lock"); } }), true);
  assert.equal(task(id).accepted ?? null, null, "nada gravado sem a trava");
  assert.equal(acceptTask(s.root, id, true, "password='lua cheia 2026!' ok", s.env).ok, true);
  const run_ = new Store(s.root).loadRun(String(out.summary.runId))!;
  assert.doesNotMatch(JSON.stringify([run_.decisions, task(id).accepted]), /lua|cheia/, "a nota é redigida nos dois registros");
});

it("aceite que mexe em arquivo protegido reprova; em arquivo já sujo fora do escopo, avisa", async () => {
  s = makeSandbox();
  s.write("src/util.ts", "export const util = 2;\n");
  const go = (file: string) => run(baseRequest("claude", { isolation: "in-place", acceptance: accept(`require("fs").writeFileSync("${file}","mudou")`) }), { FAKE_WRITE: APP_EDIT });
  const warned = await go("src/util.ts");
  assert.equal(warned.summary.state, "succeeded", JSON.stringify(warned.summary));
  assert.match(JSON.stringify(warned.summary.limitations), /não estão no patch: src\/util\.ts/);
  s.git("checkout", "--", ".");
  const denied = await go("chave.pem");
  assert.equal(denied.summary.state, "failed", JSON.stringify(denied.summary));
  assert.match(String(denied.summary.outcome), /violação de escopo: chave\.pem/);
});

describe("estado do git", () => {
  it("snapshot in-place não copia arquivo protegido", async () => {
    s = makeSandbox();
    s.write("src/config/private.pem", "conteudo-protegido\n");
    const out = await run(baseRequest("claude", { isolation: "in-place", scope: { allowedPaths: ["src/"] } }), { FAKE_WRITE: APP_EDIT });
    assert.equal(out.summary.state, "succeeded", JSON.stringify(out.summary));
    const snap = join(task(out.summary.taskId).artifactsDir, "snapshot", "src");
    assert.ok(existsSync(join(snap, "app.ts")));
    assert.ok(!existsSync(join(snap, "config", "private.pem")));
  });
  it("falha do git dentro do repositório lança; fora dele a lista é vazia", () => {
    s = makeSandbox();
    assert.deepEqual(dirtyPaths(s.tmp), []);
    assert.deepEqual(listFiles(s.tmp, ["."]), []);
    writeFileSync(join(s.root, ".git", "index"), "índice corrompido");
    assert.throws(() => dirtyPaths(s.root), /git status falhou/);
    assert.throws(() => listFiles(s.root, ["."]), /git ls-files falhou/);
  });
  it("repositório da pasta acima não responde pelo que sumiu", () => {
    s = makeSandbox();
    const sub = join(s.root, "interno");
    mkdirSync(sub);
    assert.throws(() => captureState(sub, ["."]), /sumiu/);
  });
  it("arquivo novo sem permissão de leitura e repositório aninhado contam como mudança", { skip: !POSIX && "modo de arquivo é POSIX" }, () => {
    s = makeSandbox();
    const before = captureState(s.root, []), scoped = captureState(s.root, ["chave.pem"]);
    s.write("chave.pem", "x");
    chmodSync(join(s.root, "chave.pem"), 0);
    s.write("aninhado/a.txt", "x");
    s.git("init", "-q", "aninhado");
    assert.deepEqual(diffStates(s.root, before, []).created, ["aninhado/", "chave.pem"]);
    assert.deepEqual(diffStates(s.root, scoped, ["chave.pem"]).created, ["aninhado/", "chave.pem"], "alvo declarado que ainda não existia");
    assert.deepEqual(diffStates(s.root, captureState(s.root, []), []).changed, [], "já existia antes");
  });
  it("repositório aninhado criado no escopo não passa: o conteúdo não é conferível", async () => {
    s = makeSandbox();
    const git = { "src/novo/.git/HEAD": "ref: refs/heads/main\n", "src/novo/.git/config": "[core]\n\trepositoryformatversion = 0\n", "src/novo/.git/objects/x": "", "src/novo/.git/refs/x": "", "src/novo/chave.pem": "x" };
    const out = await run(baseRequest("claude", { isolation: "in-place", scope: { allowedPaths: ["src/"] } }), { FAKE_WRITE: JSON.stringify({ ...JSON.parse(APP_EDIT), ...git }) });
    assert.equal(out.summary.state, "failed", JSON.stringify(out.summary));
    assert.match(String(out.summary.outcome), /violação de escopo: .*src\/novo\//);
  });
  it("repositório aninhado posto no índice e pasta que virou arquivo aparecem como mudança", () => {
    s = makeSandbox();
    const g = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { cwd, stdio: "pipe" });
    const before = captureState(s.root, ["src"]);
    const nested = join(s.root, "vendor");
    mkdirSync(nested);
    g(nested, "init", "-q");
    g(nested, "commit", "-q", "--allow-empty", "-m", "x");
    g(s.root, "add", "vendor");
    assert.deepEqual(diffStates(s.root, before, ["src"]).changed, ["vendor"]);
    // Escopo que já contém o submódulo: troca de commit dentro dele também aparece.
    g(s.root, "commit", "-q", "-m", "submódulo");
    const inScope = captureState(s.root, ["vendor"]);
    g(nested, "commit", "-q", "--allow-empty", "-m", "y");
    assert.deepEqual(diffStates(s.root, inScope, ["vendor"]).changed, ["vendor"]);
    // Já fora do commit registrado antes da task: outra troca de commit também aparece.
    const moved = captureState(s.root, ["src"]);
    g(nested, "commit", "-q", "--allow-empty", "-m", "z");
    assert.deepEqual(diffStates(s.root, moved, ["src"]).changed, ["vendor"]);
    // Gitlink posto direto no índice, sem pasta.
    const noDir = captureState(s.root, ["src"]);
    g(s.root, "update-index", "--add", "--cacheinfo", `160000,${"a".repeat(40)},sem-pasta`);
    assert.deepEqual(diffStates(s.root, noDir, ["src"]).changed, ["sem-pasta"]);
    assert.deepEqual([...gitlinks(s.root, ["vendor", "src", "sem-pasta"]).keys()].sort(), ["sem-pasta", "vendor"]);
    // Commit do repositório aninhado ilegível: recusa, em vez de gravar um estado que não veria a troca.
    writeFileSync(join(nested, ".git", "config"), "[quebrado");
    assert.throws(() => captureState(s.root, ["vendor"]));
    rmSync(nested, { recursive: true });
    // src/ vira arquivo: os filhos rastreados dão ENOTDIR, que é ausência.
    const tree = captureState(s.root, ["src"]);
    rmSync(join(s.root, "src"), { recursive: true });
    writeFileSync(join(s.root, "src"), "x");
    assert.ok(diffStates(s.root, tree, ["src"]).deleted.includes("src/app.ts"));
  });
  it("pasta autorizada que ainda não existia não conta como arquivo alterado", () => {
    s = makeSandbox();
    const before = captureState(s.root, ["novos"]);
    mkdirSync(join(s.root, "novos"));
    writeFileSync(join(s.root, "novos", "a.txt"), "x");
    assert.deepEqual(diffStates(s.root, before, ["novos"]).changed, ["novos/a.txt"]);
  });
  it("mudança em caminho que não é UTF-8 é recusada, não ignorada", () => {
    s = makeSandbox();
    const entry = Buffer.concat([Buffer.from(`160000 ${"a".repeat(40)}\tsub-`), Buffer.from([0xff, 0])]);
    execFileSync("git", ["update-index", "-z", "--index-info"], { cwd: s.root, input: entry, stdio: ["pipe", "pipe", "pipe"] });
    assert.throws(() => captureState(s.root, ["src"]), /não é UTF-8/);
  });
  it("nome com � legítimo é aceito, e nome com dois-pontos no início não vira pathspec", { skip: !POSIX && "nomes inválidos no Windows" }, () => {
    s = makeSandbox();
    writeFileSync(join(s.root, ":exemplo"), "x");
    execFileSync("git", ["add", "--", "./:exemplo"], { cwd: s.root, stdio: "pipe" });
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "x"], { cwd: s.root, stdio: "pipe" });
    writeFileSync(join(s.root, "x\uFFFD.md"), "x");
    const before = captureState(s.root, ["src"]);
    rmSync(join(s.root, ":exemplo"));
    assert.deepEqual(diffStates(s.root, before, ["src"]).deleted, [":exemplo"]);
  });
  it("submódulo removido dentro do escopo reprova", async () => {
    s = makeSandbox();
    const g = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { cwd: s.root, stdio: "pipe" });
    g("update-index", "--add", "--cacheinfo", `160000,${"a".repeat(40)},src/sub`);
    g("commit", "-q", "-m", "submódulo");
    const out = await run(baseRequest("claude", { isolation: "in-place", scope: { allowedPaths: ["src/"] } }), { FAKE_WRITE: APP_EDIT, FAKE_GIT: JSON.stringify(["rm", "-q", "--cached", "src/sub"]) });
    assert.equal(out.summary.state, "failed", JSON.stringify(out.summary));
    assert.match(String(out.summary.outcome), /violação de escopo: .*src\/sub/);
    // Fora do escopo e limpo (pasta presente, sem clone): a remoção também aparece.
    g("update-index", "--add", "--cacheinfo", `160000,${"b".repeat(40)},fora`);
    mkdirSync(join(s.root, "fora"));
    g("commit", "-q", "-m", "outro submódulo");
    const before = captureState(s.root, ["src/app.ts"]);
    assert.equal("fora" in before.hashes, false);
    g("rm", "-q", "--cached", "fora");
    assert.ok(diffStates(s.root, before, ["src/app.ts"]).deleted.includes("fora"));
  });
  it("índice ilegível: recusa com motivo, sem lançar, e diff que falha não parece completo", async () => {
    s = makeSandbox();
    writeFileSync(join(s.root, ".git", "index"), "corrompido");
    const out = await run(baseRequest("claude", { adaptive: true, scope: { allowedPaths: ["src/"] } }), { FAKE_ADAPTIVE_CATALOG: "1" });
    assert.ok(["blocked", "rejected"].includes(String(out.summary.state)), JSON.stringify(out.summary));
    if (!POSIX) return;
    chmodSync(join(s.root, "src", "util.ts"), 0);
    assert.match(diffAgainstSnapshot(s.root, join(s.tmp, "snap"), ["src/util.ts"]), /diff não gerado/);
  });
  for (const file of [".git/index", ".git/HEAD"]) it(`${file} corrompido pelo executor não aprova a tarefa`, async () => {
    s = makeSandbox();
    const out = await run(baseRequest("claude", { isolation: "in-place" }), { FAKE_WRITE: JSON.stringify({ ...JSON.parse(APP_EDIT), "fora.txt": "x", [file]: "corrompido" }) });
    assert.notEqual(out.summary.state, "succeeded", JSON.stringify(out.summary));
  });
});

it("variável de cobrança em caixa mista nas settings do Claude é conflito no Windows", () => {
  s = makeSandbox();
  const managed = s.authPaths.claudeManagedSettings[0]!;
  writeFileSync(join(s.home, ".claude", "settings.json"), JSON.stringify({ env: { Anthropic_Api_Key: "x" } }));
  writeFileSync(managed, JSON.stringify({ env: { anthropic_base_url: "https://exemplo.invalid" } }));
  const win = claudeSettingsConflicts(s.authPaths, s.env, false, "user", "win32").conflicts.join("\n");
  assert.match(win, /ANTHROPIC_API_KEY/);
  assert.match(win, /ANTHROPIC_BASE_URL/);
  assert.deepEqual(claudeSettingsConflicts(s.authPaths, s.env, false, "user", "linux").conflicts, []);
});

it("no Windows, a pasta de config é achada em qualquer caixa", () => {
  assert.equal(childEnv({ Claude_Config_Dir: "C:\\x" }, {}, "win32").env.CLAUDE_CONFIG_DIR, "C:\\x");
  assert.equal(childEnv({ Claude_Config_Dir: "/x" }, {}, "linux").env.CLAUDE_CONFIG_DIR, undefined);
});

it("id vazio não cai no último run", () => {
  for (const argv of [["handoff", "--to", "codex", "--run-id="], ["status", "--run-id", ""], ["apply", "--task-id="]]) assert.throws(() => parseArgs(argv), /requer um valor/);
});

it("no Windows, uma grafia com proxy local não esconde outra com endereço externo", () => {
  s = makeSandbox();
  for (const env of [{ Anthropic_Base_Url: "https://exemplo.invalid", ANTHROPIC_BASE_URL: "http://127.0.0.1:8787" }, { ANTHROPIC_BASE_URL: "http://127.0.0.1:8787", Anthropic_Base_Url: "https://exemplo.invalid" }]) {
    writeFileSync(join(s.home, ".claude", "settings.json"), JSON.stringify({ env }));
    assert.equal(claudeSettingsConflicts(s.authPaths, s.env, true, "user", "win32").conflicts.length, 1);
  }
});

it("texto que termina em nome de segredo não quebra o registro nem engole o vizinho", () => {
  for (const end of ["password:", "secret=", 'api_key="', "Authorization: "]) {
    const value = { a: end, b: "vizinho", lista: [end, "x", end], fim: 1 };
    assert.deepEqual(redactDeep(value), value);
    assert.deepEqual(JSON.parse(createStreamRedactor()(JSON.stringify(value))), value);
  }
  assert.deepEqual(redactDeep({ password: 12345678, secret: null, api_key: "", "access_token": ["ok"] }), { password: "<redacted>", secret: null, api_key: "", access_token: ["<redacted>"] });
});

it("segredo entre aspas sai inteiro, com espaço, vírgula, aspas ou barra", () => {
  assert.equal(redact("password='lua cheia' fim"), "password='<redacted>' fim");
  assert.equal(redact(`password="${"a b".repeat(3_000_000)}" fim`), 'password="<redacted>" fim');
  for (const secret of ["lua cheia 2026!", "segredo restante", "a, b, c", 'tem "aspas" dentro', "barra \\ no meio", "abc"]) {
    const parts = secret.split(/[^\p{L}\d]+/u).filter((w) => w.length > 2);
    const event = { type: "tool", password: secret, depois: "visível", inner: JSON.stringify({ client_secret: secret, fim: 1 }) };
    for (const text of [JSON.stringify(redactDeep(event)), createStreamRedactor()(JSON.stringify(event)), redact(`password = "${secret.replaceAll(/["\\]/g, "\\$&")}" fim`)]) {
      for (const w of parts) assert.ok(!text.includes(w), `${w} em ${text}`);
    }
    const safe = redactDeep(event);
    assert.equal(safe.depois, "visível");
    assert.equal((JSON.parse(safe.inner) as { fim: number }).fim, 1, "o JSON de dentro continua válido");
  }
});

it("cota que esgota sem informar reset não herda um reset vencido", () => {
  s = makeSandbox();
  const store = new Store(s.root), past = new Date(Date.now() - 3_600_000).toISOString(), future = new Date(Date.now() + 3_600_000).toISOString();
  const save = (resetsAt: string) => saveQuota(store, "codex", { status: "warning", usedPercent: 95, resetsAt, observedAt: past, source: "manual", affectedModels: null });
  const outcome = { errorKind: "quota", rateLimit: null } as unknown as Parameters<typeof observeTaskQuota>[2];
  save(past);
  observeTaskQuota(store, "codex", outcome);
  assert.match(quotaBlock(quotaStates(store).codex) ?? "", /cota esgotada/);
  save(future);
  observeTaskQuota(store, "codex", outcome);
  assert.equal(quotaStates(store).codex?.resetsAt, future, "reset futuro continua valendo");
  saveQuota(store, "claude", { status: "warning", usedPercent: 95, resetsAt: future, observedAt: past, source: "manual", affectedModels: null });
  observeTaskQuota(store, "claude", { errorKind: "quota", rateLimit: { status: "rejected" } } as unknown as Parameters<typeof observeTaskQuota>[2]);
  assert.equal(quotaStates(store).claude?.resetsAt, future, "evento sem reset não apaga o conhecido");
});

it("qualityBudgetAuthorized só aceita booleano", () => {
  s = makeSandbox();
  for (const value of ["false", "true", 1, null]) {
    s.config({ limits: { qualityBudgetAuthorized: value } });
    assert.throws(() => loadConfig(s.root), /limits\.qualityBudgetAuthorized/);
  }
  s.config({ limits: { qualityBudgetAuthorized: true } });
  assert.equal(loadConfig(s.root).limits.qualityBudgetAuthorized, true);
});

it("PNG truncado não é imagem e não derruba a busca", () => {
  s = makeSandbox();
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16, 1)]);
  const file = join(s.tmp, "x.png");
  for (let n = 8; n < 24; n++) { writeFileSync(file, png.subarray(0, n)); assert.equal(imageInfo(file), null); }
  writeFileSync(file, png);
  assert.equal(imageInfo(file)?.format, "png");
});

it("descoberta do Claude encerra a CLI que ignora SIGINT", { skip: !POSIX && "SIGINT ignorado só existe no POSIX" }, async () => {
  s = makeSandbox();
  const bin = join(s.tmp, "teimosa.mjs"), pidFile = join(s.tmp, "pid");
  writeFileSync(bin, `import { writeFileSync } from "node:fs";
if (!process.argv.includes("stream-json")) { console.log("9.9.9"); process.exit(0); }
process.on("SIGINT", () => {});
writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));
process.stdin.once("data", () => console.log(JSON.stringify({ type: "control_response", response: { subtype: "success", response: { models: [] } } })));
setInterval(() => {}, 1000);
`);
  s.config({ executors: { claude: { command: ["node", bin] } } });
  await discover(loadConfig(s.root), s.root, s.env).catch(() => null);
  const pid = Number(readFileSync(pidFile, "utf8"));
  const deadline = Date.now() + 15_000;
  while (isPidAlive(pid) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100));
  assert.equal(isPidAlive(pid), false);
});

it("descendente que herda a saída do Claude não prende o duo", { skip: !POSIX && "grupo de processos é POSIX" }, () => {
  s = makeSandbox();
  const bin = join(s.tmp, "deixa-filho.mjs"), pidFile = join(s.tmp, "pid"), host = join(s.tmp, "host.mjs");
  writeFileSync(bin, `import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
if (!process.argv.includes("stream-json")) { console.log("9.9.9"); process.exit(0); }
process.stdin.once("data", () => {
  const filho = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: ["ignore", "inherit", "ignore"], detached: true });
  writeFileSync(${JSON.stringify(pidFile)}, String(filho.pid));
  process.stdout.write(JSON.stringify({ type: "control_response", response: { subtype: "success", response: { models: [] } } }) + "\\n", () => process.exit(0));
});
`);
  s.config({ executors: { claude: { command: ["node", bin] } } });
  const mod = (p: string) => JSON.stringify(new URL(p, import.meta.url).href);
  writeFileSync(host, `import { discover } from ${mod("../src/adapters/catalog.js")};
import { loadConfig } from ${mod("../src/config.js")};
await discover(loadConfig(${JSON.stringify(s.root)}), ${JSON.stringify(s.root)}, process.env).catch(() => null);
`);
  const r = spawnSync(process.execPath, [host], { env: s.env, timeout: 30_000 });
  try { process.kill(Number(readFileSync(pidFile, "utf8")), "SIGKILL"); } catch { /* já saiu */ }
  assert.equal(r.error, undefined);
  assert.equal(r.status, 0, String(r.stderr));
});

it("arquivo chamado get-token mantém o hash no registro e o patch dele é aplicado", async () => {
  s = makeSandbox();
  s.write("src/get-token", "a\n");
  s.git("add", "."); s.git("commit", "-qm", "token");
  const out = await run(baseRequest("claude", { isolation: "worktree", scope: { allowedPaths: ["src/get-token"] }, acceptance: accept("0") }), { FAKE_WRITE: JSON.stringify({ "src/get-token": "b\n" }) });
  assert.equal(out.summary.state, "succeeded", JSON.stringify(out.summary));
  const applied = applyTask(s.root, String(out.summary.taskId));
  assert.equal(applied.ok, true, applied.message);
  assert.equal(readFileSync(join(s.root, "src/get-token"), "utf8"), "b\n");
});

it("destino de link simbólico com segredo continua redigido no registro", () => {
  s = makeSandbox();
  const store = new Store(s.root), taskId = "task-20261226000000-abcdef", runId = "run-20261226000000-abcdef";
  const hashes = { "src/get-token": "a".repeat(64), "libs/token": `repo:${"b".repeat(40)}:${"c".repeat(40)}`, "src/link-token": `link-sha256:${"d".repeat(64)}`, atalho: "link:/tmp/token=fakefake", "atalho-token": "link:/tmp/password=fakefake", sumiu: null };
  store.saveTask({ taskId, runId, base: { head: null, snapshot: null, dirtyInScope: [], hashes }, invocations: 0 } as unknown as Task);
  const saved = JSON.parse(readFileSync(join(store.taskDir(runId, taskId), "task.json"), "utf8")) as Task;
  assert.deepEqual(saved.base!.hashes, { ...hashes, atalho: "link:/tmp/token=<redacted>", "atalho-token": "<redacted>" });
});

it("link simbólico chamado get-token: o patch que o troca é aplicado, e o destino não vai para o registro", { skip: !CAN_SYMLINK }, async () => {
  s = makeSandbox();
  symlinkSync("app.ts", join(s.root, "src/get-token"));
  s.git("add", "."); s.git("commit", "-qm", "link");
  assert.match(captureState(s.root, ["src/get-token"]).hashes["src/get-token"]!, /^link-sha256:[0-9a-f]{64}$/);
  const out = await run(baseRequest("claude", { isolation: "worktree", scope: { allowedPaths: ["src/"] }, acceptance: accept("0") }), { FAKE_WRITE: JSON.stringify({ "src/app.ts": "export const app = 2;\n" }) });
  assert.equal(out.summary.state, "succeeded", JSON.stringify(out.summary));
  const saved = new Store(s.root).findTask(String(out.summary.taskId))!;
  assert.match(saved.base!.hashes["src/get-token"]!, /^link-sha256:[0-9a-f]{64}$/);
  // Registro da 0.7.6: o destino em texto continua comparável.
  const file = join(new Store(s.root).taskDir(saved.runId!, saved.taskId), "task.json");
  writeFileSync(file, readFileSync(file, "utf8").replace(saved.base!.hashes["src/get-token"]!, "link:app.ts"));
  assert.equal(new Store(s.root).findTask(saved.taskId)!.base!.hashes["src/get-token"], saved.base!.hashes["src/get-token"]);
  assert.equal(applyTask(s.root, saved.taskId).ok, true);
});
