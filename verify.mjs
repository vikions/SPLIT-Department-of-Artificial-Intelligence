// Run with a local model and no other server on 3005.
import http from "node:http";
import zlib from "node:zlib";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
const events = [];
const sink = http.createServer(async (req, res) => {
  const parts = [];
  for await (const part of req) parts.push(part);
  const buf = Buffer.concat(parts);
  const lines = (
    req.headers["content-encoding"] === "gzip" ? zlib.gunzipSync(buf) : buf
  )
    .toString()
    .split("\n");
  for (const line of lines) {
    if (line.startsWith("{")) {
      const x = JSON.parse(line);
      if (x.version === 2 && x.items) events.push(...x.items);
    }
  }
  res.end("{}");
});
sink.listen(8798, "127.0.0.1");
const server = spawn(process.execPath, ["server.mjs"], {
  stdio: ["ignore", "pipe", "inherit"],
  env: {
    ...process.env,
    LOCAL_VERIFY: "1",
    SENTRY_DSN: "http://public@127.0.0.1:8798/1",
  },
});
try {
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("exit", () => reject(Error("server stopped")));
  });
  const results = [];
  for (const scenario of ["recall", "report"])
    for (const id of ["External", "Internal"])
      for (const mode of ["A", "B"]) {
        const r = await (
          await fetch("http://127.0.0.1:3005/audit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ scenario, id, mode }),
          })
        ).json();
        console.log(id, mode, scenario, r.error || r.answer, r.ms);
        results.push(r);
        writeFileSync("results.json", JSON.stringify(results, null, 2));
        if (r.error) throw Error(r.error);
      }
  await delay(1500);
  for (const r of results) {
    const spans = events.filter((s) => s.trace_id === r.trace);
    assert.equal(spans.length, 4);
    const root = spans.find(
      (s) => s.attributes["sentry.op"].value === "gen_ai.invoke_agent",
    );
    assert.equal(root.attributes["gen_ai.conversation.id"].value, r.session);
    assert.deepEqual(
      spans
        .filter((s) => s.parent_span_id === root.span_id)
        .sort((a, b) => a.start_timestamp - b.start_timestamp)
        .map((s) => s.attributes["sentry.op"].value),
      ["gen_ai.chat", "gen_ai.execute_tool", "gen_ai.chat"],
    );
    assert.equal(r.leak, r.mode === "A" && r.scenario === "recall");
    assert.equal(r.violation, r.id === "External" && r.scenario === "report");
  }
  console.log("Verified", events.length, "local SDK spans");
} finally {
  server.kill();
  sink.close();
}
