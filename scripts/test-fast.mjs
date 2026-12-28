// Runs the suite in parallel and prints only failures and one summary line.
// Usage: node scripts/test-fast.mjs [file name without .test.js ...]   (no name = whole suite)
import { readdirSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { run } from "node:test";

const DIR = join(import.meta.dirname, "..", "dist", "tests");
// The slowest files, cut by group title. The last part is "everything no other part matched", so no test can be left out.
const SPLIT = {
  "gemini-delegate.test.js": [/^delegação ao gemini(?!:)/, /^conferência pós-tarefa: falha/, /^conferência pós-tarefa/],
  "delegate.test.js": [/^seleção e escalada/, /^(fallback adaptativo|compatibilidade de versão|esforço explícito)/, /^(worktree e base|integração paralela|snapshot e|catálogo das)/],
};

const names = [...new Set(process.argv.slice(2))].map((n) => `${n.replace(/\.test\.[jt]s$/, "")}.test.js`);
const all = readdirSync(DIR).filter((f) => f.endsWith(".test.js"));
const missing = names.filter((n) => !all.includes(n));
if (missing.length || !all.length) {
  console.error(`FAILED: no such test file in dist/tests: ${missing.join(", ") || "(empty; run the build)"}`);
  process.exit(1);
}
const files = names.length ? names : all;

const jobs = [];
for (const f of Object.keys(SPLIT).filter((f) => files.includes(f))) {
  SPLIT[f].forEach((p, i) => jobs.push({ file: f, testNamePatterns: [p], testSkipPatterns: SPLIT[f].slice(0, i) }));
  jobs.push({ file: f, testSkipPatterns: SPLIT[f] });
}
for (const f of files.filter((f) => !SPLIT[f])) jobs.push({ file: f });
const workers = Math.max(2, Math.floor(availableParallelism() / 3));

const count = { pass: 0, fail: 0, skip: 0, todo: 0 };
const started = Date.now();
async function runJob({ file, ...patterns }) {
  let ran = 0;
  for await (const { type, data } of run({ files: [join(DIR, file)], concurrency: 1, ...patterns })) {
    if (type !== "test:pass" && type !== "test:fail") continue;
    if (data.details?.type === "suite" && type === "test:pass") continue;
    // Node reports a file with no test as one passed test named after the file.
    if (type === "test:pass" && data.name === join(DIR, file)) continue;
    if (data.todo !== undefined) { count.todo++; continue; }
    if (data.skip !== undefined) { count.skip++; ran++; continue; }
    if (type === "test:pass") { count.pass++; ran++; continue; }
    const error = data.details?.error;
    if (error?.failureType === "subtestsFailed") continue;
    count.fail++; ran++;
    const cause = error?.cause ?? error;
    console.log(`FAIL ${data.file?.split("/").pop() ?? ""}:${data.line ?? ""} ${data.name}\n${String(cause?.stack ?? cause).split("\n").slice(0, 8).join("\n")}\n`);
  }
  if (!ran) { count.fail++; console.log(`FAIL a part ran no test: ${file}`); }
}
await Promise.all(Array.from({ length: workers }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) await runJob(job);
}));
console.log(`${count.fail ? "FAILED" : "OK"}: ${count.pass} passed, ${count.fail} failed, ${count.skip} skipped, ${count.todo} todo, ${Math.round((Date.now() - started) / 1000)} s`);
process.exitCode = count.fail ? 1 : 0;
