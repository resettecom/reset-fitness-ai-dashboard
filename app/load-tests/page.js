"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { clearToken, getLoadTests, isLoggedIn } from "../../lib/api";

const RUN_COMMAND =
  ".venv\\Scripts\\python.exe -m scripts.loadtest --member-id 2 --facility-id 1 --token-from-settings";

function when(iso) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function sec(n) {
  return n == null ? "—" : `${Number(n).toFixed(2)} s`;
}

function StatCard({ label, value, sub, tone }) {
  return (
    <div style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "10px 12px" }}>
      <div className="sub" style={{ marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: tone === "bad" ? "var(--red)" : undefined }}>{value}</div>
      {sub && <div className="sub" style={{ marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function errorCount(stage) {
  return Object.values(stage.errors || {}).reduce((a, b) => a + b, 0);
}

function summarise(run) {
  const stages = run.stages || [];
  const clean = stages.filter((s) => errorCount(s) === 0);
  const requests = stages.reduce((a, s) => a + s.requests, 0);
  const llm = stages.reduce((a, s) => a + (s.llm || 0), 0);
  const ok = stages.reduce((a, s) => a + s.ok, 0);
  return {
    requests,
    errors: requests - ok,
    maxCleanUsers: clean.length ? Math.max(...clean.map((s) => s.users)) : 0,
    bestRps: stages.length ? Math.max(...stages.map((s) => s.rps)) : 0,
    worstP95: stages.length ? Math.max(...stages.map((s) => s.p95)) : 0,
    aiShare: ok ? Math.round((llm / ok) * 100) : null,
  };
}

function P95Bar({ value, max }) {
  const pct = max ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 140 }}>
      <div style={{ flex: 1, height: 8, background: "#f0f0f0", borderRadius: 4 }}>
        <div style={{ width: `${pct}%`, height: 8, borderRadius: 4, background: "var(--red)" }} />
      </div>
      <span style={{ fontVariantNumeric: "tabular-nums" }}>{sec(value)}</span>
    </div>
  );
}

function RunCard({ run, latest }) {
  const sum = summarise(run);
  const maxP95 = sum.worstP95;
  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>
          {when(run.started_at)}
          {latest && <span className="pill inactive" style={{ marginLeft: 8 }}>latest</span>}
          {run.stopped_early && <span className="pill active" style={{ marginLeft: 8 }}>stopped early</span>}
        </h2>
        <div className="sub">
          {run.endpoint} · {run.target} · {run.per_user} requests per user
        </div>
      </div>
      {run.note && <div className="sub" style={{ marginTop: 4 }}>Note: {run.note}</div>}
      {run.stop_reason && <div className="error-box" style={{ marginTop: 8 }}>Stopped: {run.stop_reason}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginTop: 12 }}>
        <StatCard label="Requests" value={sum.requests} sub={`${sum.errors} failed`} tone={sum.errors ? "bad" : undefined} />
        <StatCard label="Most users with no errors" value={sum.maxCleanUsers} sub="at the same time" />
        <StatCard label="Best throughput" value={`${sum.bestRps.toFixed(1)} req/s`} />
        <StatCard label="Worst p95" value={sec(sum.worstP95)} sub="slowest 5% of answers" tone={sum.worstP95 > 10 ? "bad" : undefined} />
        <StatCard
          label="Worded by Gemini"
          value={sum.aiShare === null ? "—" : `${sum.aiShare}%`}
          sub="the rest used the template"
        />
      </div>

      <div style={{ overflowX: "auto", marginTop: 14 }}>
        <table className="usage-table">
          <thead>
            <tr>
              <th>Users at once</th><th>Requests</th><th>OK</th><th>Errors</th><th>Median</th><th>p95</th>
              <th>Max</th><th>Req/s</th><th>Gemini / template</th>
            </tr>
          </thead>
          <tbody>
            {(run.stages || []).map((s) => {
              const errs = Object.entries(s.errors || {});
              return (
                <tr key={s.users}>
                  <td>{s.users}</td>
                  <td>{s.requests}</td>
                  <td>{s.ok}</td>
                  <td style={{ color: errs.length ? "var(--red)" : undefined }}>
                    {errs.length ? errs.map(([k, v]) => `${k} ×${v}`).join(", ") : "—"}
                  </td>
                  <td>{sec(s.p50)}</td>
                  <td><P95Bar value={s.p95} max={maxP95} /></td>
                  <td>{sec(s.max)}</td>
                  <td>{Number(s.rps).toFixed(1)}</td>
                  <td>{s.llm} / {s.template}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function LoadTestsPage() {
  const router = useRouter();
  const [runs, setRuns] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    getLoadTests(20)
      .then((res) => {
        setRuns(res.runs || []);
        setError(null);
      })
      .catch((err) => {
        if (err.status === 401) {
          clearToken();
          router.replace("/login");
        } else {
          setError(err.status === 404 ? "This API has no load test endpoint yet. Update profitconnect-ai." : err.message);
        }
      });
  }, [router]);

  useEffect(() => {
    if (!isLoggedIn()) {
      router.replace("/login");
      return;
    }
    load();
  }, [load, router]);

  return (
    <div className="page">
      <div className="topbar">
        <div>
          <div className="row">
            <button className="btn-link" onClick={() => router.push("/agents")}>
              ← All agents
            </button>
            <button className="btn-link" onClick={() => router.push("/observability")}>
              Observability
            </button>
          </div>
          <h1 style={{ marginTop: 8 }}>Load tests</h1>
          <div className="sub">How the Coach recommendation API behaves with many members at once. Newest run first.</div>
        </div>
        <button className="btn-secondary" onClick={load}>Refresh</button>
      </div>

      {error && <div className="error-box">{error}</div>}
      {!runs && !error && <div className="spinner-text">Loading…</div>}

      {runs && runs.length === 0 && (
        <div className="card">
          <div className="empty-state">
            No load tests saved yet. Run one from the profitconnect-ai folder:
            <pre style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>{RUN_COMMAND}</pre>
          </div>
        </div>
      )}

      {runs && runs.map((run, i) => <RunCard key={run.id} run={run} latest={i === 0} />)}

      {runs && runs.length > 0 && (
        <div className="sub" style={{ marginTop: 8 }}>
          The test calls the real CRM and Gemini. "Gemini / template" shows how many answers Gemini worded; the rest
          fell back to the template because of the per-minute quota. Times are measured by the test script, end to end.
        </div>
      )}
    </div>
  );
}
