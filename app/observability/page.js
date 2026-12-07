"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { clearToken, getGovernance, getObservability, isLoggedIn } from "../../lib/api";

const REFRESH_MS = 10000;

function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}

function time(iso) {
  return new Date(iso).toLocaleTimeString();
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

function StatusPill({ status }) {
  const bad = status >= 400;
  return <span className={`pill ${bad ? "active" : "inactive"}`}>{status}</span>;
}

export default function ObservabilityPage() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [gov, setGov] = useState(null);
  const [error, setError] = useState(null);
  const [auto, setAuto] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [onlyErrors, setOnlyErrors] = useState(false);

  const load = useCallback(() => {
    getGovernance()
      .then(setGov)
      .catch(() => setGov(null));
    getObservability()
      .then((res) => {
        setData(res);
        setError(null);
        setUpdatedAt(new Date());
      })
      .catch((err) => {
        if (err.status === 401) {
          clearToken();
          router.replace("/login");
        } else {
          setError(err.message);
        }
      });
  }, [router]);

  useEffect(() => {
    if (!isLoggedIn()) {
      router.replace("/login");
      return undefined;
    }
    load();
    if (!auto) return undefined;
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [auto, load, router]);

  const service = data?.service;
  const reqs = data?.requests;
  const recs = data?.recommendations;
  const requestRows = (data?.recent_requests || []).filter((r) => !onlyErrors || r.status >= 400);
  const workedByModel = recs && recs.total ? Math.round((recs.model_worded / recs.total) * 100) : null;

  return (
    <div className="page">
      <div className="topbar">
        <div>
          <div className="row">
            <button className="btn-link" onClick={() => router.push("/agents")}>
              ← All agents
            </button>
            <button className="btn-link" onClick={() => router.push("/load-tests")}>
              Load tests →
            </button>
          </div>
          <h1 style={{ marginTop: 8 }}>Observability</h1>
          <div className="sub">
            Service health and recent activity
            {updatedAt && ` · updated ${updatedAt.toLocaleTimeString()}`}
          </div>
        </div>
        <div className="row">
          <label className="row" style={{ gap: 6, margin: 0 }}>
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} style={{ width: "auto" }} />
            <span style={{ fontWeight: 400, fontSize: 13 }}>Auto-refresh (10s)</span>
          </label>
          <button className="btn-secondary" onClick={load}>Refresh</button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}
      {!data && !error && <div className="spinner-text">Loading…</div>}

      {data && (
        <>
          <div className="card">
            <h2>Service</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
              <StatCard label="API" value="Up" sub={`up for ${formatUptime(service.uptime_seconds)}`} />
              <StatCard
                label="Database"
                value={service.database === "ok" ? "OK" : "Down"}
                tone={service.database === "ok" ? undefined : "bad"}
                sub="Neon / Postgres"
              />
              <StatCard label="Environment" value={service.environment} sub={service.release ? `release ${service.release.slice(0, 7)}` : "no release id"} />
              <StatCard label="Model" value={service.model || "—"} sub={service.model_wording_enabled ? "wording on" : "wording off (templates)"} />
              <StatCard label="Error tracking" value={service.error_tracking ? "On" : "Off"} sub={`logs: ${service.log_format}`} />
            </div>
          </div>

          <div className="card">
            <h2>Requests</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
              <StatCard label="Tracked requests" value={reqs.total} sub="last 500, this instance" />
              <StatCard label="Server errors (5xx)" value={reqs.server_errors} tone={reqs.server_errors ? "bad" : undefined} />
              <StatCard label="Client errors (4xx)" value={reqs.client_errors} />
              <StatCard label="Median time" value={`${reqs.p50_ms} ms`} />
              <StatCard label="Slowest 5% (p95)" value={`${reqs.p95_ms} ms`} />
            </div>
          </div>

          <div className="card">
            <h2>Recommendations &amp; tokens</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
              <StatCard label="Generated" value={recs.total} sub="last 200" />
              <StatCard
                label="Worded by model"
                value={workedByModel === null ? "—" : `${workedByModel}%`}
                sub={`${recs.template_worded} used the template`}
              />
              <StatCard label="Input tokens" value={recs.input_tokens.toLocaleString()} />
              <StatCard label="Output tokens" value={recs.output_tokens.toLocaleString()} />
              <StatCard label="Total tokens" value={recs.total_tokens.toLocaleString()} />
            </div>

            {data.recent_recommendations.length === 0 ? (
              <div className="empty-state">No recommendations since the service started.</div>
            ) : (
              <div style={{ overflowX: "auto", marginTop: 14 }}>
                <table className="usage-table">
                  <thead>
                    <tr>
                      <th>Time</th><th>Trigger</th><th>Status</th><th>Reason</th><th>Picks</th>
                      <th>Wording</th><th>Tokens (in / out)</th><th>Request ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent_recommendations.map((r) => (
                      <tr key={r.recommendation_id}>
                        <td>{time(r.ts)}</td>
                        <td>{r.trigger}</td>
                        <td>{r.status}</td>
                        <td>{r.reason_code}</td>
                        <td>{r.picks}</td>
                        <td>{r.copy_source}</td>
                        <td>{r.total_tokens ? `${r.input_tokens} / ${r.output_tokens}` : "—"}</td>
                        <td style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }}>{r.request_id.slice(0, 8)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {gov && <GovernanceSections gov={gov} />}

          <div className="card">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h2 style={{ margin: 0 }}>Recent requests</h2>
              <label className="row" style={{ gap: 6, margin: 0 }}>
                <input type="checkbox" checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} style={{ width: "auto" }} />
                <span style={{ fontWeight: 400, fontSize: 13 }}>Errors only</span>
              </label>
            </div>
            {requestRows.length === 0 ? (
              <div className="empty-state">{onlyErrors ? "No errors recorded." : "No requests recorded yet."}</div>
            ) : (
              <div style={{ overflowX: "auto", marginTop: 10 }}>
                <table className="usage-table">
                  <thead>
                    <tr><th>Time</th><th>Method</th><th>Path</th><th>Status</th><th>Duration</th><th>Request ID</th></tr>
                  </thead>
                  <tbody>
                    {requestRows.map((r, i) => (
                      <tr key={`${r.request_id}-${i}`}>
                        <td>{time(r.ts)}</td>
                        <td>{r.method}</td>
                        <td>{r.path}</td>
                        <td><StatusPill status={r.status} /></td>
                        <td>{r.duration_ms} ms</td>
                        <td style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }}>{r.request_id}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="sub" style={{ marginTop: 10 }}>
              {data.note} Search the full request ID in the server logs to see everything that request did.
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function pct(n) {
  return `${Math.round(n * 100)}%`;
}

function GovernanceSections({ gov }) {
  const budget = gov.budget;
  const used = budget.used_today || 0;
  const share = budget.daily_budget ? Math.min(used / budget.daily_budget, 1) : 0;
  const outcomes = gov.outcomes;

  return (
    <>
      <div className="card">
        <h2>Token budget</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
          <StatCard label="Used today (UTC)" value={used.toLocaleString()} sub="tokens, all instances" />
          <StatCard
            label="Daily limit"
            value={budget.daily_budget ? budget.daily_budget.toLocaleString() : "No limit"}
            sub={budget.daily_budget ? "set with DAILY_TOKEN_BUDGET" : "set DAILY_TOKEN_BUDGET to cap spend"}
          />
          <StatCard
            label="State"
            value={budget.exhausted ? "Limit reached" : "OK"}
            tone={budget.exhausted ? "bad" : undefined}
            sub={budget.exhausted ? "wording uses templates until tomorrow" : undefined}
          />
        </div>
        {budget.daily_budget > 0 && (
          <div className="goal-bar-track" style={{ marginTop: 12 }}>
            <div className="goal-bar-fill" style={{ width: `${share * 100}%` }} />
          </div>
        )}
        {gov.token_days.length > 0 && (
          <div style={{ overflowX: "auto", marginTop: 12 }}>
            <table className="usage-table">
              <thead><tr><th>Day</th><th>Model calls</th><th>Input</th><th>Output</th><th>Total</th></tr></thead>
              <tbody>
                {gov.token_days.map((d) => (
                  <tr key={d.day}>
                    <td>{d.day}</td><td>{d.calls}</td>
                    <td>{Number(d.input_tokens).toLocaleString()}</td>
                    <td>{Number(d.output_tokens).toLocaleString()}</td>
                    <td>{Number(d.total_tokens).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Outcomes</h2>
        <div className="sub" style={{ marginBottom: 10 }}>
          Of the recommendations served in the last {outcomes.days} days, how many the member booked or attended. The
          ProfitConnect backend reports these through <code>POST /v1/recommendations/&#123;id&#125;/feedback</code>.
        </div>
        {outcomes.unavailable ? (
          <div className="error-box">Outcome data could not be read from the database.</div>
        ) : outcomes.served === 0 ? (
          <div className="empty-state">No recommendations stored yet.</div>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
              <StatCard label="Served" value={outcomes.served} />
              <StatCard label="Booked or attended" value={outcomes.acted_on} />
              <StatCard label="Rate" value={pct(outcomes.rate)} />
            </div>
            <div style={{ overflowX: "auto", marginTop: 12 }}>
              <table className="usage-table">
                <thead>
                  <tr><th>Reason</th><th>Wording</th><th>Served</th><th>Booked / attended</th><th>Rate</th><th>Dismissed</th></tr>
                </thead>
                <tbody>
                  {outcomes.groups.map((g) => (
                    <tr key={`${g.reason_code}-${g.copy_source}`}>
                      <td>{g.reason_code}</td><td>{g.copy_source}</td><td>{g.served}</td>
                      <td>{g.acted_on}</td><td>{pct(g.rate)}</td><td>{g.dismissed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <div className="card">
        <h2>Audit log</h2>
        <div className="sub" style={{ marginBottom: 10 }}>Changes to prompts and knowledge bases. Entries cannot be edited or deleted.</div>
        {gov.recent_audit.length === 0 ? (
          <div className="empty-state">No changes recorded yet.</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="usage-table">
              <thead><tr><th>Time</th><th>Who</th><th>Action</th><th>Agent</th><th>Target</th><th>Request ID</th></tr></thead>
              <tbody>
                {gov.recent_audit.map((a) => (
                  <tr key={a.id}>
                    <td>{new Date(a.occurred_at).toLocaleString()}</td>
                    <td>{a.actor}</td>
                    <td>{a.action}</td>
                    <td>{a.agent_slug || "—"}</td>
                    <td>{a.target || "—"}</td>
                    <td style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }}>{(a.request_id || "").slice(0, 8)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
