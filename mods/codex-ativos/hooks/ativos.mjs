#!/usr/bin/env node
// Lista os subagentes ativos agora, em JSON: jobs queued/running do plugin openai-codex (todos os
// repositórios; job com pid morto ou reaproveitado não conta) e vagas do duo no projeto da sessão (.duo/locks/slot-*.json).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Início do processo dono do pid (ps, precisão de 1 s, arredonda para baixo); null quando não dá para saber.
// shortcut: sem ps no Windows, lá pid reaproveitado ainda conta como vivo; trocar por consulta nativa se aparecer.
// Um ps por pid em cada atualização (o mesmo pid em vários registros não repete a consulta).
// No máximo 32 ps por atualização (cada um pode levar até 1 s); passado isso, null = não dá para saber, e o
// registro continua contando (mostra a mais, nunca esconde um ativo).
const starts = new Map();
let psBudget = 32;
let semConferir = false; // o registro atual ficou sem consulta por falta de orçamento
const startOf = (pid) => {
  if (process.platform === 'win32') return null;
  if (starts.has(pid)) return starts.get(pid);
  if (psBudget-- <= 0) { semConferir = true; return null; }
  const r = spawnSync('/bin/ps', ['-p', String(pid), '-o', 'lstart='], { encoding: 'utf8', timeout: 1000, env: { LC_ALL: 'C', TZ: 'UTC0' } });
  const t = r.status === 0 ? Date.parse(`${r.stdout.trim()} UTC`) : NaN;
  starts.set(pid, Number.isFinite(t) ? t : null);
  return starts.get(pid);
};
// `at` = hora em que o pid foi gravado. Quem gravou já existia nessa hora: um processo que começou depois
// é outro, com o pid reaproveitado (reboot, volta do contador), e o registro é de um job que morreu sem fechar.
const alive = (pid, at) => {
  if (pid == null) return true; // job ainda sem processo registrado
  if (!Number.isInteger(pid) || pid <= 1) return false; // 1 = launchd/init: nunca é um executor
  try { process.kill(pid, 0); } catch (e) { if (e.code !== 'EPERM') return false; }
  const gravado = Date.parse(at);
  const inicio = Number.isFinite(gravado) ? startOf(pid) : null;
  return inicio === null || inicio <= gravado;
};
// Executor registrado da vaga: a ponte pode morrer (e ter o pid reaproveitado) com ele ainda rodando, como em
// slotActive do duo. O duo grava childPid depois de criar o executor, então o mtime da vaga é um limite de cima
// para o início dele: processo mais novo que isso é outro com o pid reaproveitado. Líder morto com o grupo vivo
// (POSIX) ainda trabalha.
const childAlive = (pid, gravadoEm) => {
  if (!Number.isInteger(pid) || pid <= 1) return false;
  try { process.kill(pid, 0); } catch (e) {
    if (e.code !== 'EPERM') {
      if (process.platform === 'win32') return false;
      try { process.kill(-pid, 0); return true; } catch (g) { return g.code === 'EPERM'; }
    }
  }
  const inicio = Number.isFinite(gravadoEm) ? startOf(pid) : null;
  return inicio === null || inicio <= gravadoEm;
};
// Campos vêm de arquivos que um repositório qualquer pode escrever: só texto, sem caracteres de controle
// (escape de terminal), separadores de linha nem controles bidi, com tamanho limitado.
const BAD = /^(?:[\u0000-\u001f\u007f-\u009f\u2028\u2029]|\p{Bidi_Control})$/u;
const clean = (v, max = 80) => {
  if (typeof v !== 'string') return '';
  // Percorre por code point (nunca parte um par substituto) e para ao juntar `max`.
  let out = '', n = 0;
  for (const ch of v) { if (BAD.test(ch)) continue; out += ch; if (++n >= max) break; }
  return out;
};
// Só arquivo regular e pequeno (nunca FIFO, /dev/zero por link etc.).
const MAX_BYTES = 256 * 1024;
const readJson = (p, max = MAX_BYTES) => {
  let fd;
  try {
    // Abre uma vez, sem seguir link e sem bloquear (FIFO), e confere o próprio descritor.
    fd = fs.openSync(p, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.size > max) return null;
    const buf = Buffer.alloc(max + 1);
    let n = 0, r;
    while (n <= max && (r = fs.readSync(fd, buf, n, buf.length - n, null)) > 0) n += r;
    if (n > max) return null; // cresceu depois do fstat
    return JSON.parse(buf.toString('utf8', 0, n));
  } catch { return null; }
  finally { if (fd !== undefined) try { fs.closeSync(fd); } catch {} }
};
const mtimeOf = (p) => { try { return fs.lstatSync(p).mtimeMs; } catch { return NaN; } };
const ativos = [];

const root = path.join(process.env.CLAUDE_PLUGIN_DATA || path.join(os.homedir(), '.claude', 'plugins', 'data', 'codex-openai-codex'), 'state');
let dirs = [];
try { dirs = fs.readdirSync(root); } catch {}
for (const d of dirs) {
  const jobs = readJson(path.join(root, d, 'state.json'))?.jobs;
  for (const j of Array.isArray(jobs) ? jobs.slice(0, 200) : []) {
    semConferir = false;
    if (!j || (j.status !== 'queued' && j.status !== 'running') || !alive(j.pid, j.updatedAt || j.startedAt || j.createdAt)) continue;
    ativos.push({
      id: clean(j.id), kind: clean(j.kindLabel) || clean(j.kind) || 'Codex',
      repo: clean(path.basename(typeof j.workspaceRoot === 'string' && j.workspaceRoot ? j.workspaceRoot : d.replace(/-[0-9a-f]{16}$/, ''))),
      startedAt: Date.parse(j.startedAt || j.createdAt) || Date.now(),
      phase: j.status === 'queued' ? 'na fila' : clean(j.phase), source: 'codex', semConferir,
    });
  }
}

// Vagas do duo: só os valores que o duo grava (enums e id de task); qualquer outro valor descarta a vaga.
const KINDS = new Set(['implement', 'review', 'test', 'investigate', 'asset']);
const ISOLATIONS = new Set(['in-place', 'worktree']);
const TASK_ID = /^task-[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const cwd = process.argv[2];
if (cwd) {
  const locks = path.join(cwd, '.duo', 'locks');
  let files = [];
  try { files = fs.readdirSync(locks).filter((f) => /^slot-(0|[1-9]\d{0,3})\.json$/.test(f)); } catch {} // até 10.000 nomes canônicos; arquivo de vaga é pequeno
  for (const f of files) {
    const p = path.join(locks, f);
    const s = readJson(p, 16 * 1024); // vaga = poucos campos e dois caminhos
    // Metadados primeiro: vaga inválida não gasta consulta de processo.
    semConferir = false;
    if (!s || !Number.isInteger(s.pid) || !KINDS.has(s.kind) || !ISOLATIONS.has(s.isolation) || typeof s.taskId !== 'string' || !TASK_ID.test(s.taskId) || !(alive(s.pid, s.startedAt) || childAlive(s.childPid, mtimeOf(p)))) continue;
    ativos.push({
      id: s.taskId, kind: `duo ${s.kind}`, repo: clean(path.basename(cwd)),
      startedAt: Date.parse(s.startedAt) || Date.now(), phase: s.isolation, source: 'duo', semConferir,
    });
  }
}

// Conferidos primeiro (mais antigo no topo): a faixa mostra só as primeiras linhas, e registro sem conferir não pode
// empurrar um ativo para fora. Entre os sem conferir, o mais novo primeiro: registro antigo é o que mais provavelmente morreu.
ativos.sort((a, b) => a.semConferir - b.semConferir || (a.semConferir ? b.startedAt - a.startedAt : a.startedAt - b.startedAt));
process.stdout.write(JSON.stringify(ativos));
