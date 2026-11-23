"use client";

import { useState } from "react";
import { getPromptVersions, rollbackPrompt } from "../../../lib/api";

export default function PromptHistory({ agentId, onRestored }) {
  const [versions, setVersions] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [expanded, setExpanded] = useState(null);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next) await load();
  }

  async function load() {
    setError(null);
    try {
      setVersions(await getPromptVersions(agentId));
    } catch (err) {
      setError(err.message);
    }
  }

  async function restore(version) {
    if (!confirm(`Restore version ${version}? It becomes the live prompt and is saved as a new version.`)) return;
    setBusy(version);
    setError(null);
    try {
      const res = await rollbackPrompt(agentId, version);
      onRestored(res);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div style={{ marginTop: 16 }}>
      <button className="btn-link" onClick={toggle}>
        {open ? "Hide prompt history" : "Prompt history"}
      </button>
      {open && (
        <div style={{ marginTop: 8 }}>
          {error && <div className="error-box">{error}</div>}
          {versions === null && !error && <div className="spinner-text">Loading…</div>}
          {versions && versions.length === 0 && (
            <div className="empty-state">No saved versions yet. Each save is recorded here.</div>
          )}
          {versions?.map((v) => (
            <div key={v.version} className="kb-doc" style={{ display: "block" }}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <div>
                  <strong>v{v.version}</strong>
                  {v.note && <span className="pill inactive" style={{ marginLeft: 8 }}>{v.note}</span>}
                  <div className="sub">
                    {v.created_by} · {new Date(v.created_at).toLocaleString()}
                  </div>
                </div>
                <div className="row">
                  <button className="btn-link" onClick={() => setExpanded(expanded === v.version ? null : v.version)}>
                    {expanded === v.version ? "Hide" : "View"}
                  </button>
                  <button className="btn-secondary" disabled={busy !== null} onClick={() => restore(v.version)}>
                    {busy === v.version ? "Restoring…" : "Restore"}
                  </button>
                </div>
              </div>
              {expanded === v.version && (
                <pre style={{ fontSize: 12, whiteSpace: "pre-wrap", background: "var(--bg-subtle)", padding: 10, borderRadius: 8, marginTop: 8 }}>
                  {v.system_prompt}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
