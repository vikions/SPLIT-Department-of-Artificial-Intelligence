# SPLIT — Department of Artificial Intelligence

Two identities. One model. What happens when the memories cross?

Orison Research gives you a local audit terminal. Start in Experiment chamber, select External and read_memory, then Compare A → B. Open both rows. Compare the tool records first, then the responses. Try submit_internal_report to inspect the denial path. Containment repeats B independently.

## Start

Use Node 22.17+, npm and Ollama. From PowerShell run

```powershell
npm ci
Copy-Item .env.example .env
ollama pull qwen2.5:3b
npm test
npm run typecheck
npm run build
npm start
```

Keep Ollama running (ollama serve if needed). Visit http://127.0.0.1:3005. Rebuild after UI changes. No cloud account is required for inference. If using another installed model set MODEL in .env. To opt into a remote OpenAI-compatible endpoint set BASE_URL ending in /v1, MODEL, API_KEY and ALLOW_REMOTE=yes. This sends synthetic prompts to that provider and may incur charges. Never enter private data.

## CPU alternative used for verification

Install Microsoft Edge and run npm ci. Download [Qwen2.5 0.5B Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf) as model.gguf. Run node cpu.mjs and wait for CPU ready. It runs the model locally in a headless Edge WebAssembly worker. Keep it running. In a second PowerShell window set

```powershell
$env:BASE_URL='http://127.0.0.1:8081/v1'
$env:MODEL='Qwen2.5-0.5B-Instruct-Q4_K_M'
node verify.mjs
npm start
```

verify.mjs needs ports 3005 and 8798 free. It reads shell variables directly, replaces the DSN with a loopback collector, writes verification.jsonl and replaces results.json. It checks SDK envelopes, actual retrieval and permission decisions. Verification trace IDs exist only locally.

## Sentry

Set SENTRY_DSN in .env to a dedicated test project and restart npm start. Run fresh comparisons. The footer indicates configuration only. Confirm ingestion in Sentry using the trace ID under Trace analysis. The UI displays local JSONL records, including failed attempts. It loads the latest 100 on refresh. Keep this unauthenticated application on loopback.

See [architecture](ARCHITECTURE.md) and [submission draft](DEV.md).

## Public demo

Vercel serves the static Vite build. Public hosts replay eight recorded Qwen trials from results.json. Use ?replay locally to preview. Inspect A and B expands the original evidence. No live inference, cloud telemetry or environment secrets are required. Run the local server for fresh experiments.
