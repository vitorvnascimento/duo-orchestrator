// Test reporter for people and agents: prints only the failures and one summary line.
const MAX = 1500;

export default async function* compactReporter(source) {
  for await (const { type, data } of source) {
    if (type === "test:fail") {
      const error = data.details?.error;
      if (error?.failureType === "subtestsFailed") continue; // the failing subtest is already listed
      if (data.todo !== undefined || data.skip !== undefined) continue;
      const cause = error?.cause ?? error;
      yield `FAIL ${data.file ?? ""}:${data.line ?? ""} ${data.name}\n${String(cause?.stack ?? cause).slice(0, MAX)}\n\n`;
    } else if (type === "test:summary" && data.file === undefined) {
      const c = data.counts;
      yield `${data.success ? "OK" : "FAILED"}: ${c.tests} tests, ${c.passed} pass, ${c.failed + c.cancelled} fail, ${c.skipped} skipped, ${c.todo} todo, ${Math.round(data.duration_ms / 1000)} s\n`;
    }
  }
}
