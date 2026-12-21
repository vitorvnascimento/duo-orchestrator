import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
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
