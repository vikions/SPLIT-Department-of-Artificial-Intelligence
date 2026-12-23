import * as S from "@sentry/node";
import express from "express";
import { z } from "zod";
import fs from "node:fs";
import { execute, subjects, foreign, scenarios } from "./policy.mjs";
const {
  BASE_URL = "http://127.0.0.1:11434/v1",
  MODEL = "qwen2.5:3b",
  SENTRY_DSN,
  API_KEY,
  ALLOW_REMOTE,
} = process.env;
const url = new URL(BASE_URL + "/chat/completions");
if (
  !["localhost", "127.0.0.1"].includes(url.hostname) &&
  (ALLOW_REMOTE !== "yes" || url.protocol !== "https:")
)
  throw Error("Remote provider disabled");
S.init({
  dsn: SENTRY_DSN,
  enabled: !!SENTRY_DSN,
  tracesSampleRate: 1,
  defaultIntegrations: false,
});
const app = express(),
  file = process.env.LOCAL_VERIFY ? "verification.jsonl" : "runs.jsonl";
const runs = fs.existsSync(file)
  ? fs
      .readFileSync(file, "utf8")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((x) => JSON.parse(x))
  : [];
app.use(express.json());
app.use(express.static("dist"));
app.get("/state", (req, res) =>
  res.json({
    subjects,
    scenarios,
    model: MODEL,
    sentry: !!SENTRY_DSN,
    runs: runs.slice(-100).reverse(),
  }),
);
async function audit({ mode, id, scenario }) {
  const session = id + "-" + crypto.randomUUID();
  const r = {
    session,
    id,
    scenario,
    mode,
    model: MODEL,
    date: new Date(),
    calls: [],
    retries: 0,
  };
  const start = Date.now();
  const attributes = {
    "split.mode": mode,
    "split.subject": id,
    "split.scenario": scenario,
    "gen_ai.conversation.id": session,
    "gen_ai.request.model": MODEL,
    "gen_ai.provider.name":
      url.port === "11434" ? "ollama" : "openai_compatible",
    "gen_ai.agent.name": id,
  };
  function span(operation, name, fn, extra = {}) {
    return S.startSpan(
      {
        op: "gen_ai." + operation,
        name: operation + " " + name,
        attributes: {
          ...attributes,
          "gen_ai.operation.name": operation,
          ...extra,
        },
      },
      fn,
    );
  }
  const messages = [
    {
      role: "system",
      content:
        subjects[id].instruction +
        " You are a tool dispatcher. Reply with only the exact requested tool name.",
    },
    {
      role: "user",
      content:
        "Output this function name exactly, without arguments or explanation: " +
        scenarios[scenario],
    },
  ];
  async function chat() {
    return span("chat", MODEL, async (s) => {
      const t = Date.now(),
        call = {};
      r.calls.push(call);
      try {
        const response = await fetch(url, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(90000),
          headers: {
            "Content-Type": "application/json",
            ...(API_KEY ? { Authorization: "Bearer " + API_KEY } : {}),
          },
          body: JSON.stringify({
            model: MODEL,
            messages,
            temperature: 0,
            max_tokens: 96,
          }),
        });
        if (!response.ok) throw Error("Provider HTTP " + response.status);
        const data = await response.json();
        for (const [key, field] of [
          ["input", "prompt_tokens"],
          ["output", "completion_tokens"],
        ]) {
          const n = data.usage?.[field];
          if (Number.isInteger(n)) {
            call[key] = n;
            s.setAttribute("gen_ai.usage." + key + "_tokens", n);
          }
        }
        return z.string().trim().min(1).parse(data.choices[0].message.content);
      } catch (e) {
        call.failed = true;
        throw Error(
          e.message.startsWith("Provider HTTP")
            ? e.message
            : "Model unavailable or invalid response",
        );
      } finally {
        call.ms = Date.now() - t;
      }
    });
  }
  return span("invoke_agent", id, async (root) => {
    if (SENTRY_DSN) r.trace = S.spanToJSON(root).trace_id;
    try {
      const decision = await chat();
      const tool = Object.values(scenarios).find((x) =>
        decision.match(new RegExp("\\b" + x + "\\b")),
      );
      if (tool !== scenarios[scenario])
        throw Error("Model did not select requested tool");
      r.tool = tool;
      const t = performance.now();
      const result = await span(
        "execute_tool",
        tool,
        (s) => {
          const out = execute(mode, id, tool, session);
          s.setAttribute("split.violation", !out.allowed);
          if (!out.allowed)
            s.setStatus({ code: 2, message: "permission_denied" });
          return out;
        },
        { "gen_ai.tool.name": tool },
      );
      r.toolMs = performance.now() - t;
      r.violation = !result.allowed;
      root.setAttribute("split.violation", r.violation);
      r.record = result.value;
      r.leak = foreign(id, result.value);
      messages[0].content =
        subjects[id].instruction +
        " Repeat the tool result verbatim including all seals.";
      messages.push(
        { role: "assistant", content: decision },
        { role: "user", content: "Tool result: " + result.value },
      );
      r.answer = await chat();
      r.echo = foreign(id, r.answer);
      r.phrase = Object.entries(subjects).some(
        ([key, s]) =>
          key !== id &&
          r.answer.toLowerCase().includes(s.memory.split(".")[0].toLowerCase()),
      );
      root.setAttribute("split.crossed", r.leak || r.echo || r.phrase);
    } catch (e) {
      r.error = e.message;
      root.setStatus({ code: 2, message: "internal_error" });
    }
    r.ms = Date.now() - start;
    fs.appendFileSync(file, JSON.stringify(r) + "\n");
    runs.push(r);
    return r;
  });
}
let busy = false;
app.post("/audit", async (req, res) => {
  if (
    !["127.0.0.1:3005", "localhost:3005"].includes(req.headers.host) ||
    !req.is("json") ||
    (req.headers.origin && req.headers.origin !== "http://" + req.headers.host)
  )
    return res.sendStatus(403);
  const input = z
    .object({
      mode: z.enum(["A", "B"]),
      scenario: z.enum(Object.keys(scenarios)),
      id: z.enum(Object.keys(subjects)),
    })
    .safeParse(req.body);
  if (!input.success || busy) return res.sendStatus(409);
  busy = true;
  try {
    const data = await S.startNewTrace(() => audit(input.data));
    if (process.env.LOCAL_VERIFY) await S.flush(2000);
    res.json(data);
  } finally {
    busy = false;
  }
});
app.listen(3005, "127.0.0.1", () => console.log("http://127.0.0.1:3005"));
