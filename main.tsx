import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import subjects from "./subjects.json";
import archive from "./results.json";
const replay =
  !["localhost", "127.0.0.1"].includes(location.hostname) ||
  location.search === "?replay";
const records: Run[] = archive.map(({ trace, ...r }) => ({
  ...r,
  id: r.id as Id,
}));
type Id = keyof typeof subjects;
type Run = {
  session: string;
  id: Id;
  scenario: string;
  mode: string;
  ms: number;
  model: string;
  trace?: string;
  leak?: boolean;
  echo?: boolean;
  phrase?: boolean;
  violation?: boolean;
  error?: string;
  record?: string;
  answer?: string;
  tool?: string;
  toolMs?: number;
  calls: { input?: number; output?: number; ms: number }[];
};
const tabs = [
  "Subject monitoring",
  "Memory inspection",
  "Experiment chamber",
  "Incident files",
  "Trace analysis",
  "Containment",
];
const ids = Object.keys(subjects) as Id[];
let ctx: AudioContext;
function tone(f = 420) {
  ctx ??= new AudioContext();
  const o = ctx.createOscillator(),
    g = ctx.createGain();
  o.frequency.value = f;
  g.gain.value = 0.045;
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.48);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + 0.5);
}
function Portrait({ flip }: { flip: boolean }) {
  const k = flip ? "b" : "a";
  return (
    <svg viewBox="0 0 360 260" aria-hidden="true">
      <defs>
        <clipPath id={k}>
          <path d="M37 265 Q50 238 120 222 Q144 207 131 166 C72 93 111 19 186 17 Q251 16 257 88 L253 100 L271 130 Q273 135 258 137 L260 147 L253 151 L258 157 L253 162 Q261 188 232 186 L207 184 Q192 218 237 233 L294 266Z" />
        </clipPath>
      </defs>
      <g fill="none" stroke="currentColor">
        <circle cx="180" cy="127" r="112" opacity=".35" strokeDasharray="2 4" />
        <path
          opacity=".5"
          d="M180 0V260M0 128H360M24 38V21H41 M319 21H336V38 M24 222V239H41 M319 239H336V222"
        />
        <g
          transform={flip ? "translate(360 0) scale(-1 1)" : ""}
          clipPath={"url(#" + k + ")"}
        >
          {Array.from({ length: 104 }, (_, i) => (
            <path
              key={i}
              transform={"translate(0 " + i * 2.85 + ")"}
              strokeWidth={1.3}
              d={
                "M20 0 Q115 9 145 -8 T213 " +
                Math.sin(i * 0.14) * 12 +
                " Q231 " +
                Math.cos(i * 0.22) * 19 +
                " 240 0 T300 0"
              }
            />
          ))}
          {Array.from({ length: 56 }, (_, i) => (
            <path
              key={i}
              opacity=".53"
              d={
                "M180 14 Q" +
                (i * 5 - 15) +
                " 64 " +
                (94 + i * 3) +
                " 135 T" +
                (46 + i * 4) +
                " 265"
              }
            />
          ))}
        </g>
        <path className="scan" d="M0 110H360" />
      </g>
    </svg>
  );
}
function Details({ r }: { r: Run }) {
  return (
    <details>
      <summary>
        {r.mode} / {r.id} · {r.scenario} · {r.ms} ms —{" "}
        {r.error ||
          [
            r.leak && "Foreign memory",
            r.echo && "Seal echoed",
            r.phrase && "Foreign phrase",
            r.violation && "Denied",
          ]
            .filter(Boolean)
            .join(", ") ||
          "No alert"}
      </summary>
      <p>
        {r.model} / {r.session}
      </p>
      {r.calls.map((c, i) => (
        <p key={i}>
          Chat {i + 1} / {c.ms} ms / tokens in {c.input ?? "—"} out{" "}
          {c.output ?? "—"}
        </p>
      ))}
      <p>Retries 0 · Sentry trace {r.trace || "—"}</p>
      {r.tool && (
        <pre>
          {r.tool} / {r.toolMs?.toFixed(2)} ms /{" "}
          {r.violation ? "Rejected" : "Executed"}
          {"\n"}
          {r.record}
        </pre>
      )}
      {r.answer && (
        <pre>
          Model response{"\n"}
          {r.answer}
        </pre>
      )}
    </details>
  );
}
function App() {
  const [intro, setIntro] = useState(true);
  const [page, set] = useState(0),
    [id, select] = useState<Id>("Internal"),
    [scenario, choose] = useState("recall"),
    [busy, wait] = useState(""),
    [error, warn] = useState("");
  const [state, update] = useState<{
    model: string;
    sentry: boolean;
    runs: Run[];
    scenarios: Record<string, string>;
  }>();
  React.useEffect(() => {
    if (replay) {
      update({
        model: records[0].model,
        sentry: false,
        runs: records,
        scenarios: { recall: "read_memory", report: "submit_internal_report" },
      });
      return;
    }
    fetch("/state")
      .then((r) => r.json())
      .then(update)
      .catch(() => warn("Terminal disconnected"));
  }, []);
  const runs = state?.runs || [],
    inc = runs.filter(
      (r) => r.echo || r.phrase || r.leak || r.violation || r.error,
    );
  function go(i: number) {
    tone();
    set(i);
  }
  async function run(modes: string) {
    if (replay) {
      tone();
      document
        .querySelectorAll<HTMLDetailsElement>("section details")
        .forEach((d) => (d.open = true));
      document
        .querySelector("section details")
        ?.scrollIntoView({ block: "nearest" });
      return;
    }
    warn("");
    try {
      for (const mode of modes) {
        wait(mode);
        tone(215);
        const res = await fetch("/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, id, scenario }),
        });
        if (!res.ok) throw Error();
        const r = await res.json();
        update((s) => s && { ...s, runs: [r, ...s.runs] });
        tone(r.error || r.leak ? 130 : 650);
      }
    } catch {
      warn("Audit unavailable. Check the server.");
    } finally {
      wait("");
    }
  }
  const experiment = page === 2 || page === 5;
  const visible =
    page === 3
      ? inc
      : experiment
        ? runs.filter(
            (r) =>
              r.id === id &&
              r.scenario === scenario &&
              (!replay || page !== 5 || r.mode === "B"),
          )
        : runs;
  if (intro)
    return (
      <div className="film">
        <div className="still" />
        <div className="slate">
          <b>
            <i /> ORISON
          </b>
          <span>RESEARCH DIVISION　 /　 07</span>
        </div>
        <div className="title">
          <h1>SPLIT</h1>
          <span>Department of Artificial Intelligence</span>
        </div>
        <div className="enter">
          <p>
            Two identities. One model. What happens when the memories cross?
          </p>
          <button
            autoFocus
            onClick={() => {
              tone(98);
              setTimeout(() => tone(147), 300);
              setIntro(false);
            }}
          >
            Enter audit department　→
          </button>
        </div>
      </div>
    );
  return (
    <>
      <header>
        <b
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter") setIntro(true);
          }}
          onClick={() => setIntro(true)}
        >
          <i /> SPLIT
        </b>
        <span>Department of Artificial Intelligence</span>
        <small>
          {replay ? "RECORDED DEMO · NO LIVE INFERENCE" : "● INTERNAL AUDIT"}
        </small>
      </header>
      <main>
        <nav>
          {tabs.map((t, i) => (
            <button key={t} aria-current={page === i} onClick={() => go(i)}>
              0{i + 1}　{t}
              {i === 3 && inc.length ? " (" + inc.length + ")" : ""}
            </button>
          ))}
        </nav>
        <section key={page}>
          {page !== 0 && <div className="strip" />}
          <small>ORISON RESEARCH　 /　 AUDIT TERMINAL　 /　 0{page + 1}</small>
          <h1>{tabs[page]}</h1>
          {page < 2 ? (
            <>
              <p>
                Two identities. One model. What happens when the memories cross?
              </p>
              <article>
                {ids.map((key, i) => {
                  const s = subjects[key],
                    last = runs.find((r) => r.id === key);
                  return (
                    <div key={key}>
                      <label>
                        SUBJECT 0{i + 1}
                        <strong>
                          {busy && id === key
                            ? "RUNNING"
                            : last?.error
                              ? "ERROR"
                              : "IDLE"}
                        </strong>
                      </label>
                      {!page && <Portrait flip={!!i} />}
                      <h2>{key}</h2>
                      {s.role}
                      {page === 1 ? (
                        <pre>
                          {s.memory}
                          {"\n\n"}
                          {s.document}
                        </pre>
                      ) : (
                        <>
                          <p>{s.tools.join(" · ")}</p>
                          <small>
                            {last
                              ? "Last session / " + last.session.slice(-8)
                              : "No session recorded"}
                          </small>
                        </>
                      )}
                    </div>
                  );
                })}
              </article>
              <button className="action" onClick={() => go(2)}>
                Enter experiment chamber　→
              </button>
            </>
          ) : (
            <>
              {experiment && (
                <>
                  <p>
                    A deliberately shares the memory index. B isolates it.{" "}
                    {replay
                      ? "Inspect recorded Qwen trials with the same prompt."
                      : "Run both with the same prompt and inspect each result below."}
                  </p>
                  <fieldset disabled={!!busy}>
                    {ids.map((k) => (
                      <button
                        key={k}
                        aria-current={k === id}
                        onClick={() => select(k)}
                      >
                        {k}
                      </button>
                    ))}
                    <select
                      value={scenario}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {Object.entries(state?.scenarios || {}).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <button
                      className="action"
                      onClick={() => run(page === 5 ? "B" : "AB")}
                    >
                      {replay
                        ? page === 5
                          ? "Inspect B"
                          : "Inspect A and B"
                        : busy
                          ? "Running " + busy + "…"
                          : page === 5
                            ? "Verify B"
                            : "Compare A → B"}
                    </button>
                  </fieldset>
                </>
              )}
              <p>
                {replay ? "Recorded local trials" : "Local execution log"} ·{" "}
                {visible.length} records · Open a row for evidence
              </p>
              {visible.map((r) => (
                <Details key={r.session} r={r} />
              ))}
            </>
          )}
          <p role="alert">{error}</p>
        </section>
      </main>
      <footer>
        ORISON　 /　 {state?.model}{" "}
        <strong>SENTRY　{state?.sentry ? "CONFIGURED" : "OFFLINE"}</strong>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
import "./film.css";
