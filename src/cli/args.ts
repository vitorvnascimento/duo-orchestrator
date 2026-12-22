// Leitura dos argumentos do duo. Fica fora do main.ts, que executa o comando ao ser importado.
export type Args = { _: string[]; flags: Record<string, string | true> };

const BOOLEAN_FLAGS = new Set(["json", "apply", "overwrite", "reject", "help", "version", "refresh", "check", "quiet", "no-adaptive", "confirm-executor-stopped", "ack-drift"]);

/** Opções aceitas por comando: uma opção desconhecida é erro (evita flags ignoradas em silêncio). */
export const COMMAND_FLAGS: Record<string, string[]> = {
  doctor: ["release-slot", "confirm-executor-stopped"],
  init: ["brain", "apply", "overwrite"],
  delegate: ["request", "resume", "timeout-sec", "no-adaptive"],
  models: ["refresh"],
  recommend: ["kind", "needs", "paths", "risk", "brain", "brain-model", "request"],
  status: ["run-id"],
  report: ["run-id"],
  cancel: ["run-id"],
  apply: ["task-id", "ack-drift"],
  accept: ["task-id", "reject", "note"],
  handoff: ["to", "run-id", "next"],
  quota: ["provider", "used-percent", "resets-at", "note"],
  update: ["apply", "check", "quiet"],
  "gemini-state": ["older-than"],
};
export const GLOBAL_FLAGS = ["json", "help", "version"];

const KNOWN_FLAGS = new Set([...Object.values(COMMAND_FLAGS).flat(), ...GLOBAL_FLAGS]);
/** Comandos com subcomando; os demais não aceitam nada solto (`--ack-drift false` não pode virar confirmação). */
const SUBCOMMANDS: Record<string, string[]> = { quota: ["refresh", "show", "set"], "gemini-state": ["prune"] };

/** Argumento solto era ignorado em silêncio: `duo status run-x` mostrava tudo e `duo quota refesh` mostrava a cota velha. */
export function unexpectedArgs(args: Args): string | null {
  const [cmd = "", sub] = args._;
  if (!COMMAND_FLAGS[cmd]) return null;
  const subs = SUBCOMMANDS[cmd];
  if (subs && sub !== undefined && !subs.includes(sub)) return `subcomando desconhecido: duo ${cmd} ${sub} (use ${subs.join(", ").replace(/, ([^,]*)$/, " ou $1")})`;
  const extra = args._.slice(subs ? 2 : 1);
  if (!extra.length) return null;
  const hint = COMMAND_FLAGS[cmd].includes("run-id") ? "; para escolher um run, use --run-id <id>" : COMMAND_FLAGS[cmd].includes("task-id") ? "; para escolher a task, use --task-id <id>" : "";
  return `argumento inesperado: ${extra.join(" ")} (duo ${cmd} só aceita opções com --${hint})`;
}

export function unknownFlags(cmd: string, flags: Record<string, string | true>): string[] {
  const allowed = COMMAND_FLAGS[cmd];
  if (!allowed) return [];
  return Object.keys(flags).filter((k) => !allowed.includes(k) && !GLOBAL_FLAGS.includes(k));
}

export function parseArgs(argv: string[]): Args {
  const out: Args = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const k = eq < 0 ? a.slice(2) : a.slice(2, eq);
      if (BOOLEAN_FLAGS.has(k)) {
        // `--apply=false` valeria como ligado: recusa em vez de fazer o contrário do pedido.
        if (eq >= 0) throw new Error(`--${k} não aceita valor; use só --${k}`);
        out.flags[k] = true;
      } else if (eq >= 0) out.flags[k] = a.slice(eq + 1);
      // Nome que nenhum comando aceita: guardado sem valor para sair como "opção desconhecida".
      else if (!KNOWN_FLAGS.has(k)) out.flags[k] = true;
      else {
        const next = argv[i + 1];
        if (next === undefined || next.startsWith("--")) throw new Error(`--${k} requer um valor`);
        out.flags[k] = next;
        i++;
      }
    } else out._.push(a);
  }
  // Id vazio (variável de shell sem valor) cairia no último run ou em "todos".
  for (const k of ["run-id", "task-id", "resume"]) if (typeof out.flags[k] === "string" && !out.flags[k].trim()) throw new Error(`--${k} requer um valor`);
  return out;
}

export function str(args: Args, k: string): string | undefined {
  const v = args.flags[k];
  return typeof v === "string" ? v : undefined;
}
