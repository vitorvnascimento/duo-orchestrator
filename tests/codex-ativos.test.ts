import { strict as assert } from "node:assert";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../../mods/codex-ativos/hooks/ativos.mjs", import.meta.url));

// O pid deste teste está vivo; só a hora do registro diz se o job/vaga é dele ou de um processo antigo que morreu.
it("codex-ativos descarta job e vaga cujo pid vivo é de um processo mais novo que o registro", { skip: process.platform === "win32" }, (t) => {
  const probe = spawnSync("/bin/ps", ["-p", String(process.pid), "-o", "lstart="], { encoding: "utf8", env: { ...process.env, LC_ALL: "C", TZ: "UTC0" } });
  if (probe.error || probe.status !== 0) { t.skip(`ps indisponível: ${(probe.error as NodeJS.ErrnoException | undefined)?.code ?? probe.status}`); return; }
  const root = mkdtempSync(join(tmpdir(), "duo-ativos-"));
  try {
    const agora = new Date().toISOString(), antigo = "2020-01-01T00:00:00.000Z";
    const job = (id: string, at: string) => ({ id, kind: "review", status: "running", phase: "verifying", pid: process.pid, startedAt: at, updatedAt: at });
    mkdirSync(join(root, "data/state/repo-0123456789abcdef"), { recursive: true });
    writeFileSync(join(root, "data/state/repo-0123456789abcdef/state.json"), JSON.stringify({ jobs: [job("review-vivo", agora), job("review-zumbi", antigo)] }));
    const slot = (taskId: string, at: string) => JSON.stringify({ pid: process.pid, kind: "review", isolation: "worktree", taskId, startedAt: at });
    mkdirSync(join(root, "proj/.duo/locks"), { recursive: true });
    writeFileSync(join(root, "proj/.duo/locks/slot-1.json"), slot("task-viva", agora));
    writeFileSync(join(root, "proj/.duo/locks/slot-2.json"), slot("task-zumbi", antigo));
    // Ponte com pid reaproveitado, mas o executor registrado segue vivo: a vaga continua ativa.
    writeFileSync(join(root, "proj/.duo/locks/slot-3.json"), JSON.stringify({ ...JSON.parse(slot("task-filho-vivo", antigo)), childPid: process.pid }));
    // Executor com pid reaproveitado: a vaga foi gravada (mtime) antes de o processo dono do pid começar.
    writeFileSync(join(root, "proj/.duo/locks/slot-4.json"), JSON.stringify({ ...JSON.parse(slot("task-filho-zumbi", antigo)), childPid: process.pid }));
    utimesSync(join(root, "proj/.duo/locks/slot-4.json"), new Date(antigo), new Date(antigo));
    const r = spawnSync(process.execPath, [SCRIPT, join(root, "proj")], { encoding: "utf8", env: { ...process.env, CLAUDE_PLUGIN_DATA: join(root, "data") } });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual((JSON.parse(r.stdout) as { id: string }[]).map((a) => a.id).sort(), ["review-vivo", "task-filho-vivo", "task-viva"]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// Sem orçamento de ps (mais de 32 pids), o registro sem conferir vai para o fim: nunca tira um ativo conferido da faixa.
it("codex-ativos põe registros sem conferir depois dos conferidos quando o orçamento de ps acaba", { skip: process.platform === "win32" }, (t) => {
  const probe = spawnSync("/bin/ps", ["-p", String(process.pid), "-o", "lstart="], { encoding: "utf8", env: { ...process.env, LC_ALL: "C", TZ: "UTC0" } });
  if (probe.error || probe.status !== 0) { t.skip(`ps indisponível: ${(probe.error as NodeJS.ErrnoException | undefined)?.code ?? probe.status}`); return; }
  const root = mkdtempSync(join(tmpdir(), "duo-ativos-"));
  const filhos = Array.from({ length: 40 }, () => spawn(process.execPath, ["-e", "setTimeout(()=>{},60000)"], { stdio: "ignore" }));
  try {
    const antigo = "2020-01-01T00:00:00.000Z";
    // Pids vivos mais novos que o registro: conferidos, são zumbis; os que passam do orçamento ficam sem conferir.
    const agora = new Date().toISOString();
    const jobs = [{ id: "review-vivo", status: "running", pid: process.pid, startedAt: agora, updatedAt: agora },
      ...filhos.map((c, i) => ({ id: `zumbi-${i}`, status: "running", pid: c.pid, startedAt: antigo, updatedAt: antigo }))];
    mkdirSync(join(root, "data/state/repo-0123456789abcdef"), { recursive: true });
    writeFileSync(join(root, "data/state/repo-0123456789abcdef/state.json"), JSON.stringify({ jobs }));
    const r = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8", env: { ...process.env, CLAUDE_PLUGIN_DATA: join(root, "data") } });
    assert.equal(r.status, 0, r.stderr);
    const lista = JSON.parse(r.stdout) as { id: string; semConferir: boolean }[];
    // 32 consultas: o vivo e 31 zumbis conferidos (descartados); os 9 zumbis restantes ficam sem conferir.
    assert.equal(lista.length, 10, JSON.stringify(lista.map((a) => a.id)));
    assert.equal(lista[0]?.id, "review-vivo");
    assert.ok(lista.slice(1).every((a) => a.semConferir), JSON.stringify(lista.slice(0, 3)));
  } finally { for (const c of filhos) c.kill(); rmSync(root, { recursive: true, force: true }); }
});
