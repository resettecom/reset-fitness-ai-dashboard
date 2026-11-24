"use client";

import { useEffect, useState } from "react";
import { generateRecommendation, loadRecommendationContext } from "../../../lib/api";

// Test page for the Coach Recommendations agent.
//   1. Enter a member id  -> the backend uses its CRM tools to load that member's context.
//   2. Review / fix what the CRM did not provide (highlighted) -> Generate.
//   3. See the picks the way the app would show them, plus why each was chosen.
// Nothing is saved or booked.

const REASONS = {
  usual_slot: "Usual class and time",
  usual_time_changed: "Usual class, time changed",
  similar_class: "Similar class",
  goal_match: "Matches their goal",
  favourite_match: "Most-attended classes",
  health_conservative: "Gentle option (health rules)",
  new_member_assessment: "Assessment first",
};

// The "Assessments done" chips are hidden for now. Set to true to show them again.
const SHOW_ASSESSMENTS = false;

const MISSING_LABEL = {
  goal: "Goal",
  frequency_per_week: "Exercise frequency",
  has_health_condition: "Health conditions",
  recent_attendance: "Attendance history",
  attendance_summary: "Attendance summary",
  assessments_done: "Assessments done",
};

export default function RecommendationPanel({ agentId, saveVersion }) {
  const [memberId, setMemberId] = useState("");
  const [facilityId, setFacilityId] = useState(""); // blank = the API's default facility
  const [planWeek, setPlanWeek] = useState("next");
  const [loaded, setLoaded] = useState(null); // response of the context call
  const [ctx, setCtx] = useState(null); // editable copy of loaded.context
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [showRaw, setShowRaw] = useState(false);
  const [showAttendance, setShowAttendance] = useState(true);

  // Saving the wording prompt changes the output: drop the old result.
  useEffect(() => {
    setResult(null);
  }, [saveVersion]);

  async function handleLoad() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await loadRecommendationContext(agentId, memberId.trim(), planWeek, facilityId.trim());
      const rec = await generateRecommendation(agentId, { ...res.context, plan_week: planWeek }, facilityId.trim());
      setResult(rec);
      setLoaded(res);
      setCtx(res.context);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerate() {
    setGenerating(true);
    setError(null);
    try {
      setResult(await generateRecommendation(agentId, { ...ctx, plan_week: planWeek }, facilityId.trim()));
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  }

  function handleStartOver() {
    setLoaded(null);
    setCtx(null);
    setResult(null);
    setError(null);
  }

  const set = (patch) => setCtx((c) => ({ ...c, ...patch }));
  const missing = new Set(loaded?.missing || []);
  const options = loaded?.options;

  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h2 style={{ margin: 0 }}>Recommendation test</h2>
        <div className="sub">
          Enter a member id and facility id. The agent loads that member&apos;s details from the CRM and generates
          the picks in one step. Nothing is saved or booked.
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}

      {/* Step 1: member id */}
      <div className="row" style={{ alignItems: "flex-end", flexWrap: "wrap", gap: 12 }}>
        <div>
          <label style={{ margin: "0 0 6px" }}>Member ID</label>
          <input
            type="text"
            inputMode="numeric"
            style={{ width: 160 }}
            placeholder="e.g. 6"
            value={memberId}
            disabled={!!loaded}
            onChange={(e) => setMemberId(e.target.value.replace(/\D/g, ""))}
            onKeyDown={(e) => e.key === "Enter" && memberId && !loaded && handleLoad()}
          />
        </div>
        <div>
          <label style={{ margin: "0 0 6px" }}>Facility ID</label>
          <input
            type="text"
            inputMode="numeric"
            style={{ width: 120 }}
            placeholder="default"
            value={facilityId}
            disabled={!!loaded}
            onChange={(e) => setFacilityId(e.target.value.replace(/\D/g, ""))}
            onKeyDown={(e) => e.key === "Enter" && memberId && !loaded && handleLoad()}
          />
        </div>
        <div>
          <label style={{ margin: "0 0 6px" }}>Plan for</label>
          <select value={planWeek} disabled={!!loaded} onChange={(e) => setPlanWeek(e.target.value)}>
            <option value="next">Next week (Mon–Sun)</option>
            <option value="current">Rest of this week</option>
          </select>
        </div>
        {!loaded ? (
          <button className="btn" onClick={handleLoad} disabled={loading || !memberId}>
            {loading ? "Getting recommendations…" : "Get recommendations"}
          </button>
        ) : (
          <button className="btn-secondary" onClick={handleStartOver} disabled={generating}>
            Change member
          </button>
        )}
      </div>

      {/* Step 2: the result */}
      {result && (
        <div className="goal-result">
          <div className="goal-result-head">
            <div>
              <div className="goal-result-title">{result.headline}</div>
              <div className="sub">
                {result.week_start} → {result.week_end}
              </div>
            </div>
            <span className="goal-result-total">
              {result.picks.length} pick{result.picks.length === 1 ? "" : "s"}
            </span>
          </div>

          <div style={{ margin: "8px 0 12px" }}>{result.message}</div>

          {result.picks.map((p, i) => {
            const c = p.recommended_class;
            return (
              <div
                key={i}
                style={{
                  background: "#161616",
                  color: "#fff",
                  borderRadius: 12,
                  padding: "12px 14px",
                  marginBottom: 10,
                }}
              >
                <div style={{ fontSize: 12, opacity: 0.75 }}>
                  {new Date(c.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}
                  {" · "}
                  {c.start_time}
                </div>
                <div style={{ fontWeight: 700, fontSize: 16 }}>{c.class_name}</div>
                <div style={{ fontSize: 12, opacity: 0.75 }}>
                  {c.category}
                  {c.coach ? ` · ${c.coach}` : ""} · {c.spots_left} spots left
                </div>
                <div className="row" style={{ marginTop: 8, gap: 8, flexWrap: "wrap" }}>
                  <span className="pill inactive">{REASONS[p.reason_code] || p.reason_code}</span>
                  {p.note && <span style={{ fontSize: 12, opacity: 0.85 }}>{p.note}</span>}
                </div>
              </div>
            );
          })}

          {result.picks.length === 0 && <div className="empty-state">No class to recommend ({result.reason_code}).</div>}

          <div className="sub" style={{ marginTop: 10 }}>
            {result.pattern
              ? `Usual days: ${result.pattern.days.join(", ")}${result.pattern.time ? ` at ${result.pattern.time}` : ""} · `
              : "No usual pattern found · "}
            status: {result.status} · reason: {result.reason_code} · wording: {result.copy_source} · rules {result.rules_version}
          </div>
          <div className="sub">Valid until {new Date(result.expires_at).toLocaleString()}</div>

          {result.reasoning?.length > 0 && (
            <div className="goal-reasoning" style={{ marginTop: 12 }}>
              <div className="goal-reasoning-title">Reasoning</div>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {result.reasoning.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="sub" style={{ marginTop: 10 }}>
            {result.usage
              ? `Tokens: ${result.usage.input_tokens} in / ${result.usage.output_tokens} out` +
                (result.usage.thinking_tokens ? ` / ${result.usage.thinking_tokens} thinking` : "") +
                ` · ${result.usage.total_tokens} total · ${result.usage.model}`
              : "Tokens: none used (template wording, no model call)"}
          </div>

          <button className="btn-link" style={{ marginTop: 8 }} onClick={() => setShowRaw((s) => !s)}>
            {showRaw ? "Hide" : "Show"} raw response
          </button>
          {showRaw && (
            <pre style={{ fontSize: 12, whiteSpace: "pre-wrap", background: "var(--bg-subtle)", padding: 10, borderRadius: 8 }}>
              {JSON.stringify(result, null, 2)}
            </pre>
          )}
        </div>
      )}

      {/* Step 3: what the CRM returned for this member */}
      {loaded && ctx && result && (
        <>
          {loaded.notes.length > 0 && (
            <div className="retest-banner">
              {loaded.notes.map((n, i) => (
                <div key={i}>{n}</div>
              ))}
            </div>
          )}

          <section className="goal-section">
            <div className="goal-section-title">Member details from the CRM</div>
            {SHOW_ASSESSMENTS && missing.size > 0 && (
              <div className="sub" style={{ marginBottom: 10 }}>
                Highlighted fields were not found in the CRM. Set them by hand to test.
              </div>
            )}
            {SHOW_ASSESSMENTS && <div className="goal-grid">
              {/* Goal, exercise frequency and health condition are not used yet; recommendations use attendance only.
              <Field label="Goal" missing={missing.has("goal")}>
                <select className="goal-select" value={ctx.goal || ""} onChange={(e) => set({ goal: e.target.value || null })}>
                  <option value="">— Not specified —</option>
                  {options.goals.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </Field>
              <Field label="Exercise frequency" missing={missing.has("frequency_per_week")}>
                <select
                  className="goal-select"
                  value={ctx.frequency_per_week || ""}
                  onChange={(e) => set({ frequency_per_week: e.target.value || null })}
                >
                  <option value="">— Not specified —</option>
                  {options.frequencies.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </Field>
              <Field label="Health condition (any other than None)" missing={missing.has("has_health_condition")}>
                <label className="goal-check" style={{ margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={!!ctx.has_health_condition}
                    onChange={(e) => set({ has_health_condition: e.target.checked })}
                  />
                  <span>Has a condition (limits the picks to gentle classes)</span>
                </label>
              </Field>
              */}
              <Field label="Assessments done" missing={missing.has("assessments_done")}>
                <div className="goal-chips">
                  {options.assessments.map((a) => {
                    const on = ctx.assessments_done.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        className={`goal-chip${on ? " on" : ""}`}
                        onClick={() =>
                          set({ assessments_done: on ? ctx.assessments_done.filter((x) => x !== a) : [...ctx.assessments_done, a] })
                        }
                      >
                        {a}
                      </button>
                    );
                  })}
                </div>
              </Field>
            </div>}

            {ctx.attendance_summary && (
              <div style={{ marginTop: 14 }}>
                <div className="goal-q">
                  Attendance summary:{" "}
                  <strong>{ctx.attendance_summary.total_attended}</strong> classes
                  {ctx.attendance_summary.start_date && ctx.attendance_summary.end_date &&
                    ` (${ctx.attendance_summary.start_date} → ${ctx.attendance_summary.end_date})`}
                  {ctx.attendance_summary.favourite_time && ` · favourite time ${ctx.attendance_summary.favourite_time}`}
                </div>
                <div className="grid-two" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginTop: 8 }}>
                  <table className="usage-table">
                    <thead><tr><th>Category</th><th>Attended</th></tr></thead>
                    <tbody>
                      {ctx.attendance_summary.disciplines.map((d) => (
                        <tr key={d.discipline_name}><td>{d.discipline_name}</td><td>{d.attended}</td></tr>
                      ))}
                    </tbody>
                  </table>
                  <table className="usage-table">
                    <thead><tr><th>Class</th><th>Attended</th></tr></thead>
                    <tbody>
                      {ctx.attendance_summary.classes.map((c) => (
                        <tr key={`${c.class_id}-${c.class_name}`}><td>{c.class_name}</td><td>{c.attended}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {ctx.recent_attendance.length === 0 && ctx.booked_class_ids.length === 0 && (
                  <div className="sub" style={{ marginTop: 6 }}>
                    The CRM summary has no visit dates or upcoming bookings, so usual weekdays are not detected and
                    already-booked classes are not excluded.
                  </div>
                )}
              </div>
            )}
            {ctx.attendance_summary && missing.has("attendance_summary") && (
              <span className="pill active">not loaded</span>
            )}

            <div style={{ marginTop: 14 }}>
              <div className="goal-q">
                Already booked: <strong>{(loaded.upcoming_bookings || []).length}</strong> upcoming class
                {(loaded.upcoming_bookings || []).length === 1 ? "" : "es"}
                {missing.has("booked_class_ids") && <span className="pill active" style={{ marginLeft: 8 }}>not loaded</span>}
              </div>
              {(loaded.upcoming_bookings || []).length > 0 ? (
                <>
                  <table className="usage-table" style={{ marginTop: 8 }}>
                    <thead>
                      <tr><th>Date</th><th>Class</th><th>Category</th><th>Time</th></tr>
                    </thead>
                    <tbody>
                      {loaded.upcoming_bookings.map((b, i) => (
                        <tr key={i}>
                          <td style={{ whiteSpace: "nowrap" }}>
                            {b.date} ({new Date(b.date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short" })})
                          </td>
                          <td>{b.class_name || "—"}</td>
                          <td>{b.category}</td>
                          <td style={{ whiteSpace: "nowrap" }}>{toAmPm(b.start_time)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="sub" style={{ marginTop: 6 }}>No picks are made on these days.</div>
                </>
              ) : (
                !missing.has("booked_class_ids") && <div className="sub" style={{ marginTop: 6 }}>No upcoming bookings.</div>
              )}
            </div>

            {ctx.recent_attendance.length > 0 && <div style={{ marginTop: 14 }}>
              <div className="goal-q">
                Attendance history:{" "}
                <strong>{ctx.recent_attendance.length}</strong> classes
                {missing.has("recent_attendance") && <span className="pill active" style={{ marginLeft: 8 }}>not loaded</span>}
                {ctx.recent_attendance.length > 0 && (
                  <button className="btn-link" style={{ marginLeft: 10 }} onClick={() => setShowAttendance((s) => !s)}>
                    {showAttendance ? "Hide" : "Show"}
                  </button>
                )}
              </div>
              {showAttendance && (
                <table className="usage-table" style={{ marginTop: 8 }}>
                  <thead>
                    <tr><th>Date</th><th>Class</th><th>Category</th><th>Time</th></tr>
                  </thead>
                  <tbody>
                    {ctx.recent_attendance.map((a, i) => (
                      <tr key={i}>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {a.date} ({new Date(a.date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short" })})
                        </td>
                        <td>{a.class_name || "—"}</td>
                        <td>{a.category}</td>
                        <td style={{ whiteSpace: "nowrap" }}>{toAmPm(a.start_time)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>}

            {Object.keys(loaded.crm_keys || {}).length > 0 && (
              <details style={{ marginTop: 12 }}>
                <summary className="sub" style={{ cursor: "pointer" }}>Fields returned by the CRM (names only)</summary>
                {Object.entries(loaded.crm_keys).map(([tool, keys]) => (
                  <div key={tool} className="sub" style={{ marginTop: 6 }}>
                    <strong>{tool}:</strong> {keys.join(", ")}
                  </div>
                ))}
              </details>
            )}
          </section>

          <div className="row">
            <button className="btn" onClick={handleGenerate} disabled={generating}>
              {generating ? "Generating…" : result ? "Generate again" : "Generate recommendation"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// "07:30" or "18:05:00" -> "7:30 AM" / "6:05 PM"; anything else is shown as given.
function toAmPm(raw) {
  const m = /^(\d{1,2}):(\d{2})/.exec(raw || "");
  if (!m) return raw || "—";
  const h = Number(m[1]);
  if (h > 23) return raw;
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

function Field({ label, missing, children }) {
  return (
    <div
      className="goal-field"
      style={missing ? { outline: "2px solid #f5b5b5", outlineOffset: 4, borderRadius: 6 } : undefined}
    >
      <div className="goal-q">
        {label}
        {missing && <span className="pill active" style={{ marginLeft: 8 }}>not found</span>}
      </div>
      {children}
    </div>
  );
}
