import express from "express";
import { chromium } from "playwright-core";
const app = express();
app.use(express.json());
app.use("/lib", express.static("node_modules/@wllama/wllama/esm"));
app.get("/weights", (req, res) =>
  res.sendFile("model.gguf", { root: process.cwd() }),
);
app.get("/", (req, res) => res.send("<title>Orison CPU</title>"));
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage();
page.on("console", (m) => {
  if (m.type() === "error") console.error(m.text());
});
app.listen(8081, "127.0.0.1");
await page.goto("http://127.0.0.1:8081");
await page.evaluate(async () => {
  const { Wllama } = await import("/lib/index.js");
  window.llm = new Wllama({ default: "/lib/wasm/wllama.wasm" });
  await llm.loadModel([await (await fetch("/weights")).blob()], {
    n_threads: 1,
    n_ctx: 1024,
  });
});
app.post("/v1/chat/completions", async (req, res) => {
  if (!req.is("json") || req.headers.origin) return res.sendStatus(403);
  const result = await page.evaluate(
    (messages) =>
      llm.createChatCompletion({ messages, max_tokens: 80, temperature: 0 }),
    req.body.messages,
  );
  res.json(result);
});
console.log("CPU ready");
