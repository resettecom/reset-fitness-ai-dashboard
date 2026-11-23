"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  clearToken,
  deleteKbDoc,
  getAgent,
  getWeeklyGoalRun,
  isLoggedIn,
  listKbDocs,
  listWeeklyGoalRuns,
  resetAgentModel,
  resetAgentSystemPrompt,
  runWeeklyGoalBatch,
  getWeeklyGoalOptions,
  generateWeeklyGoal,
  testChat,
  toggleKbDoc,
  updateAgentModel,
  updateAgentSystemPrompt,
  uploadKbDoc,
} from "../../../lib/api";
import WhatsAppQr from "./WhatsAppQr";
import RecommendationPanel from "./RecommendationPanel";
import PromptHistory from "./PromptHistory";
export default function AgentDetailPage() {
  const router = useRouter();
  const params = useParams();
  const agentId = params.id;

  const [agent, setAgent] = useState(null);
  const [error, setError] = useState(null);
  // Bumped every time Configuration is saved (or reset). TestChatPanel
  // watches this to start a fresh test session and prompt a re-test —
  // the agent's behavior just changed, so a stale chat history would be
  // testing against the OLD persona and giving misleading results.
  const [saveVersion, setSaveVersion] = useState(0);
  // Left column (Configuration + Knowledge base) can be folded away to give
  // the right panel the full width.
  const [configCollapsed, setConfigCollapsed] = useState(false);

  useEffect(() => {
    if (!isLoggedIn()) {
      router.replace("/login");
      return;
    }
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId]);

  function refresh() {
    setError(null);
    getAgent(agentId)
      .then(setAgent)
      .catch((err) => {
        if (err.status === 401) {
          clearToken();
          router.replace("/login");
        } else {
          setError(err.message);
        }
      });
  }

  if (error) {
    return (
      <div className="page">
        <div className="error-box">{error}</div>
        <button className="btn-link" onClick={() => router.push("/agents")}>
          ← Back to agents
        </button>
      </div>
    );
  }

  if (!agent) {
    return (
      <div className="page">
        <div className="spinner-text">Loading…</div>
      </div>
    );
  }

  return (
    <>
      <div className="page agent-detail-page">
        <div className="topbar">
          <div>
            <button className="btn-link" onClick={() => router.push("/agents")}>
              ← All agents
            </button>
            <h1 style={{ marginTop: 8 }}>{agent.name}</h1>
            <div className="sub">slug: {agent.slug}</div>
          </div>
        </div>

        <div className={`agent-layout${configCollapsed ? " left-collapsed" : ""}`}>
          <div className="agent-layout-left">
            <button
              className="btn-secondary"
              style={{ marginBottom: 12 }}
              onClick={() => setConfigCollapsed((c) => !c)}
              title={configCollapsed ? "Show configuration" : "Hide configuration"}
            >
              {configCollapsed ? "»" : "« Hide configuration"}
            </button>
            {!configCollapsed && (
              <>
                <ConfigPanel
                  agent={agent}
                  onSaved={() => {
                    refresh();
                    setSaveVersion((v) => v + 1);
                  }}
                />
                <KnowledgeBasePanel agentId={agentId} />
              </>
            )}
          </div>
          <div className="agent-layout-right">
            {agent.slug === "member-goal-setter" ? (
              <GoalGeneratorPanel agentId={agentId} defaultModel={agent.active_model} />
            ) : agent.slug === "coach-recommendations" ? (
              <RecommendationPanel agentId={agentId} saveVersion={saveVersion} />
            ) : (
              <>
                {agent.slug === "riley-whatsapp" && <WhatsAppQr />}
                <TestChatPanel agentId={agentId} saveVersion={saveVersion} />
              </>
            )}
          </div>
        </div>
      </div>

      {/* Batch testing panel hidden for now - flip SHOW_WEEKLY_GOAL_BATCH to bring it back. */}
      {SHOW_WEEKLY_GOAL_BATCH && agent.slug === "member-goal-setter" && (
        <div className="page" style={{ maxWidth: 1400, paddingTop: 0 }}>
          <WeeklyGoalBatchPanel agentId={agentId} defaultModel={agent.active_model} />
        </div>
      )}
    </>
  );
}

const SHOW_WEEKLY_GOAL_BATCH = false;

function ConfigPanel({ agent, onSaved }) {
  const [systemPrompt, setSystemPrompt] = useState(agent.system_prompt);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState(null);
  const [savedAt, setSavedAt] = useState(null);

  const dirty = systemPrompt !== agent.system_prompt;

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      await updateAgentSystemPrompt(agent.id, systemPrompt);
      setSavedAt(new Date());
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    if (!confirm("Revert this agent's system prompt to its hardcoded default?")) return;
    setResetting(true);
    setError(null);
    try {
      const res = await resetAgentSystemPrompt(agent.id);
      setSystemPrompt(res.system_prompt);
      setSavedAt(new Date());
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="card">
      <h2>Configuration</h2>
      {error && <div className="error-box">{error}</div>}

      <label>Name</label>
      <div className="readonly-field">{agent.name}</div>

      <label>Description</label>
      <div className="readonly-field">{agent.description || "—"}</div>

      {agent.slug === "member-goal-setter" && <ModelSwitcher agent={agent} onSaved={onSaved} />}

      <label>System prompt</label>
      <textarea rows={14} value={systemPrompt} onChange={(e) => setSystemPrompt(e.target.value)} />

      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn" onClick={handleSave} disabled={!dirty || saving}>
          {saving ? "Saving…" : "Save changes"}
        </button>
        <button className="btn-secondary" onClick={handleReset} disabled={resetting || saving}>
          {resetting ? "Resetting…" : "Reset to default"}
        </button>
        {!dirty && savedAt && <span className="saved-tag">Saved — takes effect on the next message</span>}
      </div>

      <PromptHistory
        agentId={agent.id}
        onRestored={(res) => {
          setSystemPrompt(res.system_prompt);
          setSavedAt(new Date());
          onSaved();
        }}
      />
    </div>
  );
}

// Model switcher — member-goal-setter only (see routers/admin.py's
// module docstring for why this is a deliberate, narrow exception:
// this agent has no booking gate / real-money action to review before
// changing models, unlike tribe-app/pfc).
function ModelSwitcher({ agent, onSaved }) {
  const [model, setModel] = useState(agent.active_model);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState(null);
  const [savedAt, setSavedAt] = useState(null);

  const dirty = model !== agent.active_model;

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      await updateAgentModel(agent.id, model);
      setSavedAt(new Date());
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setResetting(true);
    setError(null);
    try {
      const res = await resetAgentModel(agent.id);
      setModel(res.model);
      setSavedAt(new Date());
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setResetting(false);
    }
  }

  return (
    <>
      <label>Model</label>
      {error && <div className="error-box">{error}</div>}
      <div className="row">
        <input
          type="text"
          list="member-goal-setter-model-suggestions"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder="gemini-3.5-flash-lite"
          style={{ flex: 1 }}
        />
        <datalist id="member-goal-setter-model-suggestions">
          {MODEL_SUGGESTIONS.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <button className="btn" onClick={handleSave} disabled={!dirty || saving} style={{ flexShrink: 0 }}>
          {saving ? "Saving…" : "Save"}
        </button>
        <button className="btn-secondary" onClick={handleReset} disabled={resetting || saving} style={{ flexShrink: 0 }}>
          {resetting ? "Resetting…" : "Reset"}
        </button>
      </div>
      {!dirty && savedAt && (
        <div className="saved-tag" style={{ marginBottom: 16 }}>
          Saved — takes effect on this agent&apos;s next message
        </div>
      )}
    </>
  );
}

function KnowledgeBasePanel({ agentId }) {
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId]);

  function refresh() {
    listKbDocs(agentId).then(setDocs).catch((err) => setError(err.message));
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const res = await uploadKbDoc(agentId, file);
      if (res.indexed === false) {
        setError(`Uploaded, but indexing failed (it still works via full-KB fallback): ${res.index_error}`);
      }
      refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleToggle(docId) {
    try {
      await toggleKbDoc(agentId, docId);
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(docId, filename) {
    if (!confirm(`Delete "${filename}" from this agent's knowledge base?`)) return;
    try {
      await deleteKbDoc(agentId, docId);
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="card">
      <h2>Knowledge base</h2>
      {error && <div className="error-box">{error}</div>}

      <div className="row" style={{ marginBottom: 12 }}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".md,.txt"
          onChange={handleFileChange}
          disabled={uploading}
        />
        {uploading && <span className="spinner-text">Uploading…</span>}
      </div>

      {docs === null ? (
        <div className="spinner-text">Loading…</div>
      ) : docs.length === 0 ? (
        <div className="empty-state">No documents yet. Upload a .md or .txt file above.</div>
      ) : (
        <div>
          {docs.map((doc) => (
            <div className="kb-doc" key={doc.id}>
              <span className={doc.active ? "filename" : "filename inactive"}>{doc.filename}</span>
              <div className="row">
                <span className={`pill ${doc.active ? "active" : "inactive"}`}>
                  {doc.active ? "active" : "inactive"}
                </span>
                <button className="btn-secondary" onClick={() => handleToggle(doc.id)}>
                  {doc.active ? "Deactivate" : "Activate"}
                </button>
                <button className="btn-danger" onClick={() => handleDelete(doc.id, doc.filename)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// The agents reply with lightweight markdown — **bold** for class names,
// and "• " as an inline bullet separator between schedule items, all
// inside one plain string with no real newlines (see RULES/prompts in
// common/config.py). Dumped as raw text, "**Hurricane**" and "•" show up
// literally instead of rendering — this turns that into actual bold text
// and a real bullet list. Deliberately NOT a markdown library: the output
// only ever uses these two constructs, so a full parser is more than
// this needs.
function renderMessageContent(text) {
  const paragraphs = text.split(/\n+/).filter(Boolean);
  return paragraphs.map((para, pi) => {
    const bulletParts = para
      .split(/\s*•\s*/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (bulletParts.length > 1) {
      const [intro, ...items] = bulletParts;
      return (
        <div key={pi}>
          {intro && <div>{renderBold(intro)}</div>}
          <ul className="chat-bullets">
            {items.map((item, i) => (
              <li key={i}>{renderBold(item)}</li>
            ))}
          </ul>
        </div>
      );
    }
    return <div key={pi}>{renderBold(para)}</div>;
  });
}

function renderBold(text) {
  const segments = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return segments.map((seg, i) =>
    seg.startsWith("**") && seg.endsWith("**") ? (
      <strong key={i}>{seg.slice(2, -2)}</strong>
    ) : (
      <span key={i}>{seg}</span>
    )
  );
}

// Must match common/booking_gate.py's CONFIRM_SENTINEL exactly — shared
// by convention (different language/runtime), not by import. This
// question text is generated in Python code, not composed by the model
// (see booking_gate.py's intercept_book_class), so the sentinel is
// reliably present exactly when a real booking is genuinely pending —
// safe to key real Yes/No buttons off of, unlike model-authored text.
const CONFIRM_SENTINEL = "[confirm_buttons]";

function stripConfirmSentinel(text) {
  const hasConfirmButtons = text.includes(CONFIRM_SENTINEL);
  const cleaned = text.replace(CONFIRM_SENTINEL, "").trim();
  return { text: cleaned, hasConfirmButtons };
}

function TestChatPanel({ agentId, saveVersion }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [needsRetest, setNeedsRetest] = useState(false);
  const isFirstRender = useRef(true);
  const chatLogRef = useRef(null);

  useEffect(() => {
    if (isFirstRender.current) { isFirstRender.current = false; return; }
    setMessages([]); setSessionId(null); setNeedsRetest(true); setError(null);
  }, [saveVersion]);

  useEffect(() => {
    if (chatLogRef.current) chatLogRef.current.scrollTop = chatLogRef.current.scrollHeight;
  }, [messages, sending]);

  async function handleSend(textOverride) {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    setError(null);
    setMessages((m) => [...m, { role: "user", content: text }]);
    if (textOverride === undefined) setInput("");
    setSending(true);
    try {
      const res = await testChat(agentId, text, sessionId);
      setSessionId(res.session_id);
      setMessages((m) => [
        ...m,
        { role: "assistant", content: res.reply, awaitingConfirmation: !!res.awaiting_confirmation },
      ]);
      setNeedsRetest(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  function handleQuickReply(value) { handleSend(value); }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  }

  return (
    <div className="card chat-panel">
      <h2>Test chat</h2>
      <div className="sub" style={{ marginBottom: 12 }}>
        Uses a throwaway conversation thread — it never touches real member or staff chat history.
      </div>
      {needsRetest && (
        <div className="retest-banner">
          Settings were saved — this started a fresh test session. Send a message to verify the update.
        </div>
      )}
      {error && <div className="error-box">{error}</div>}

      <div className="chat-log" ref={chatLogRef}>
        {messages.length === 0 ? (
          <div className="empty-state">Send a message to start a test conversation.</div>
        ) : (
          messages.map((m, i) => {
            if (m.role !== "assistant") {
              return (
                <div key={i} className={`chat-msg ${m.role}`}>
                  {m.content}
                </div>
              );
            }
            const isLatest = i === messages.length - 1;
            return (
              <div key={i} className="chat-msg assistant">
                {renderMessageContent(m.content)}
                {m.awaitingConfirmation && isLatest && (
                  <div className="confirm-buttons">
                    <button className="btn" onClick={() => handleQuickReply("yes")} disabled={sending}>
                      Yes, book it
                    </button>
                    <button className="btn-secondary" onClick={() => handleQuickReply("no")} disabled={sending}>
                      No
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
        {sending && (
          <div className="chat-msg assistant typing-bubble">
            <span className="typing-dot" />
            <span className="typing-dot" />
            <span className="typing-dot" />
          </div>
        )}
      </div>

      <div className="row chat-input-row">
        <input
          type="text"
          placeholder="Type a test message…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={sending}
        />
        <button
          className={`btn${needsRetest ? " pulse" : ""}`}
          onClick={() => handleSend()}
          disabled={sending || !input.trim()}
        >
          {sending ? "…" : "Send"}
        </button>
      </div>
    </div>
  );
}

// Member goal setter's replacement for test chat: type in a goal and last
// week's per-category sessions, get that member's goal for this week. Goal
// list and per-category caps come from the backend so they can't drift
// from weekly_session_planner_v2.py.
// Grouped and worded like the app's own questionnaire (Fitness / History /
// Lifestyle), with its real answer options. `multi` fields are "check all
// that apply" (sent comma-separated). Fields with no `options` are free
// text - the app has no option list for them. The goal itself is the
// dropdown above this section.
const PROFILE_SECTIONS = [
  {
    title: "Personal",
    fields: [
      { key: "Gender", label: "Gender", options: ["Female", "Male"] },
      { key: "Age", label: "Age", placeholder: "e.g. 34" },
    ],
  },
  {
    title: "Fitness",
    fields: [
      {
        key: "Current activities", label: "Do you do any activities? (check all that apply)", multi: true,
        options: ["Swimming", "Running", "Gym", "Walking", "Cycling", "Tennis", "Yoga", "Pilates", "Martial Arts", "Other", "None"],
      },
      {
        key: "Exercise frequency", label: "How often do you exercise?",
        options: ["1-2 times / week", "3-4 times / week", "5-6 times / week", "Daily", "Never"],
      },
      { key: "Active", label: "How long have you been exercising?", options: ["Less than a year", "1-3 years", "3+ years"] },
      {
        key: "Goal seriousness", label: "How serious are you about achieving your goals?",
        options: ["Not Really", "1", "2", "3", "4", "5", "Motivated"],
      },
    ],
  },
  {
    title: "History",
    fields: [
      {
        key: "Conditions", label: "Do you have or have you had any of the following? (check all that apply)", multi: true,
        options: [
          "Heart Attack", "Broken Bone(s)", "Surgery", "High Stress", "High Blood Pressure", "Dental Problems",
          "Insomnia or Sleep Problems", "Headaches or Migraines", "Back or Neck Pain", "Joint or Muscle Injuries",
          "Spinal Disorder (Scoliosis, Lordosis & kyphosis)", "Other", "None",
        ],
      },
      { key: "Medications", label: "Are you taking any medications?", options: ["No", "Yes"] },
      { key: "Smoker", label: "Do you smoke?", options: ["Yes", "No", "Social / Occasional"] },
      { key: "Alcohol consumption", label: "Do you consume alcohol?", options: ["Daily", "Moderately", "Occasionally", "Never"] },
      {
        key: "Medical treatment",
        label: "Have you or are you receiving any medical advice/treatment that could hinder your ability to exercise?",
        placeholder: "e.g. Physiotherapy",
      },
    ],
  },
  {
    title: "Lifestyle",
    fields: [
      { key: "Diet", label: "How would you describe your diet?", options: ["Healthy", "Balanced", "Unhealthy"] },
      { key: "Number of meals", label: "How many meals do you eat typically in a day?", placeholder: "e.g. 3" },
      { key: "Calories awareness", label: "Do you know how many calories you eat in a day?", options: ["Yes", "No"] },
      {
        key: "Supplements", label: "Do you take any supplements?", multi: true,
        options: ["None", "Vitamins", "Protein", "Creatine", "Pre-workout", "Other"],
      },
      { key: "Weak, fatigued or sluggish", label: "Do you ever feel weak, fatigued or sluggish?", options: ["Yes", "No"] },
      { key: "Digestive discomforts", label: "Do you ever experience digestive discomforts?", options: ["Yes", "No"] },
      { key: "Stress level", label: "How do you describe your stress levels?", options: ["High", "Manageable", "Low"] },
      { key: "Sleep hours", label: "How many hours sleep do you get each night?", options: ["6 or less", "7 or more"] },
      {
        key: "Nutrition and exercise",
        label: "Would a properly structured nutrition and exercise program benefit you?",
        options: ["Yes", "No"],
      },
      { key: "Look and feel", label: "Are you happy with the way you look and feel?", options: ["Yes", "No"] },
    ],
  },
];

function GoalGeneratorPanel({ agentId, defaultModel }) {
  const [options, setOptions] = useState(null);
  const [profile, setProfile] = useState({});
  const [goal, setGoal] = useState("");
  const [lastWeek, setLastWeek] = useState({});
  const mode = "llm-only";
  const [model, setModel] = useState(defaultModel || "gemini-3.5-flash-lite");
  const [dryRun, setDryRun] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    getWeeklyGoalOptions(agentId)
      .then((opts) => {
        setOptions(opts);
        setGoal(opts.goals[0] || "");
      })
      .catch((err) => setError(err.message));
  }, [agentId]);

  function setCategory(cat, raw, cap) {
    const digits = raw.replace(/\D/g, "");
    setLastWeek((prev) => ({ ...prev, [cat]: digits === "" ? "" : String(Math.min(Number(digits), cap)) }));
  }

  async function handleGenerate() {
    setGenerating(true);
    setError(null);
    try {
      const lastWeekSessions = Object.fromEntries(
        Object.keys(options.category_caps).map((cat) => [cat, Number(lastWeek[cat] || 0)])
      );
      const filledProfile = Object.fromEntries(
        Object.entries(profile).filter(([, v]) => v && v.trim()).map(([k, v]) => [k, v.trim()])
      );
      setResult(await generateWeeklyGoal(agentId, { goal, lastWeekSessions, profile: filledProfile, mode, dryRun, model }));
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
      // The result renders at the top of the scrolling area - bring it into view.
      scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function handleReset() {
    setProfile({});
    setLastWeek({});
    setResult(null);
    setError(null);
    if (options) setGoal(options.goals[0] || "");
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  const row = result?.result;
  const totalFields = PROFILE_SECTIONS.reduce((n, s) => n + s.fields.length, 0);
  const filledCount = Object.values(profile).filter((v) => v && v.trim()).length;

  return (
    <div className="card goal-panel">
      {/* Fixed header: stays put while the form below scrolls. */}
      <div className="goal-panel-header">
        <h2 style={{ margin: 0 }}>Generate goal</h2>
        <div className="sub">
          Enter the member&apos;s goal and last week&apos;s sessions to generate this week&apos;s goal. Nothing is saved.
        </div>
      </div>

      <div className="goal-panel-scroll" ref={scrollRef}>
        {error && <div className="error-box">{error}</div>}

        {!options ? (
          !error && <div className="spinner-text">Loading…</div>
        ) : (
          <>
            {row && (
              <div className="goal-result">
                <div className="goal-result-head">
                  <div>
                    <div className="goal-result-title">{goal}</div>
                    <div className="sub">This week&apos;s recommendation</div>
                  </div>
                  <span className="goal-result-total">
                    {Object.values(row.category_targets).reduce((a, b) => a + b, 0)} sessions
                  </span>
                </div>
                {Object.entries(row.category_targets).map(([cat, n]) => (
                  <div key={cat} className="goal-bar-row">
                    <span className="goal-bar-label">{cat}</span>
                    <div className="goal-bar-track">
                      <div className="goal-bar-fill" style={{ width: `${(n / options.category_caps[cat]) * 100}%` }} />
                    </div>
                    <span className="goal-bar-value">{n} / {options.category_caps[cat]}</span>
                  </div>
                ))}
                {row.rationale && (
                  <div className="goal-reasoning">
                    <div className="goal-reasoning-title">Reasoning</div>
                    {row.rationale}
                  </div>
                )}
                {row.input_tokens + row.output_tokens > 0 && (
                  <div className="sub" style={{ marginTop: 10 }}>
                    {row.input_tokens} in / {row.output_tokens} out tokens · {formatUsd(row.cost_usd)}
                  </div>
                )}
                {(row.qa.over_cap || row.qa.missing_category) && (
                  <div className="error-box" style={{ marginTop: 10 }}>
                    {row.qa.over_cap && "Model went over a category cap. "}
                    {row.qa.missing_category && "Goal's categories missing from the result."}
                  </div>
                )}
              </div>
            )}

            <section className="goal-section">
              <div className="goal-section-title">Goal &amp; last week</div>
              <div className="goal-field">
                <div className="goal-q">Fitness goal</div>
                <select className="goal-select" value={goal} onChange={(e) => setGoal(e.target.value)}>
                  {options.goals.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div className="goal-q" style={{ marginTop: 14 }}>Sessions attended last week</div>
              <div className="goal-grid goal-grid-sessions">
                {Object.entries(options.category_caps).map(([cat, cap]) => (
                  <div key={cat} className="goal-field">
                    <div className="goal-hint">{cat} · max {cap}</div>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="0"
                      value={lastWeek[cat] ?? ""}
                      onChange={(e) => setCategory(cat, e.target.value, cap)}
                    />
                  </div>
                ))}
              </div>
            </section>

            <div className="goal-details-intro">
              <div className="goal-details-title">Member details</div>
              <div className="sub">Optional. Any answers you fill in are sent to the model.</div>
            </div>

            {PROFILE_SECTIONS.map((section) => (
              <section key={section.title} className="goal-section">
                <div className="goal-section-title">{section.title}</div>
                <div className="goal-grid">
                  {section.fields.map(({ key, label, options: choices, multi, placeholder }) => (
                    <div key={key} className={`goal-field${multi ? " goal-field-wide" : ""}`}>
                      <div className="goal-q">{label}</div>
                      {multi ? (
                        <div className="goal-chips">
                          {choices.map((v) => {
                            const picked = (profile[key] ?? "").split(", ").filter(Boolean);
                            const on = picked.includes(v);
                            return (
                              <button
                                key={v}
                                type="button"
                                className={`goal-chip${on ? " on" : ""}`}
                                onClick={() =>
                                  setProfile((prev) => ({
                                    ...prev,
                                    [key]: (on ? picked.filter((p) => p !== v) : [...picked, v]).join(", "),
                                  }))
                                }
                              >
                                {v}
                              </button>
                            );
                          })}
                        </div>
                      ) : choices ? (
                        <select
                          className={`goal-select${profile[key] ? "" : " empty"}`}
                          value={profile[key] ?? ""}
                          onChange={(e) => setProfile((prev) => ({ ...prev, [key]: e.target.value }))}
                        >
                          <option value="">— Not specified —</option>
                          {choices.map((v) => (
                            <option key={v} value={v}>{v}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          placeholder={placeholder}
                          value={profile[key] ?? ""}
                          onChange={(e) => setProfile((prev) => ({ ...prev, [key]: e.target.value }))}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}

            {/* Hybrid mode is hidden for now - the form always runs the model
                ("llm-only"). The backend still supports hybrid. */}
            <section className="goal-section">
              <div className="goal-section-title">Run settings</div>
              <div className="goal-grid">
                <div className="goal-field">
                  <div className="goal-q">Model</div>
                  <input type="text" value={model} onChange={(e) => setModel(e.target.value)} />
                </div>
                <label className="goal-check">
                  <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} />
                  <span>Dry run (no model call, estimated tokens)</span>
                </label>
              </div>
            </section>
          </>
        )}
      </div>

      {/* Fixed footer: Generate is always reachable without scrolling. */}
      <div className="goal-panel-footer">
        <span className="sub">
          {filledCount} of {totalFields} member details filled
        </span>
        <div className="goal-footer-actions">
          <button className="btn-secondary" onClick={handleReset} disabled={generating}>
            Reset
          </button>
          <button className="btn" onClick={handleGenerate} disabled={generating || !goal || !options}>
            {generating ? "Generating…" : "Generate goal"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Short header labels for the real bookable categories (see
// member_goal_setter/weekly_session_planner_v2.py's CATEGORY_CAPS) —
// full names would blow out the results table's column width.
const CATEGORY_COLUMNS = [
  { key: "Cardio", label: "Cardio" },
  { key: "Strength", label: "Strength" },
  { key: "Shape", label: "Shape" },
  { key: "Strength & Conditioning", label: "SSC" },
  { key: "Wellness", label: "Wellness" },
  { key: "Red Light Therapy", label: "RLT" },
];

const MODE_OPTIONS = [
  { value: "hybrid", label: "Hybrid: rules decide the numbers, model only writes the rationale" },
  { value: "llm-only", label: "Prompt only: the model decides the numbers and the rationale" },
];

function formatUsd(value) {
  return `$${Number(value || 0).toFixed(4)}`;
}

// Known Gemini models worth trying - a datalist suggestion, not a
// restriction, since new models ship faster than this list will be kept
// current. Any "gemini-..." string is accepted by the backend.
const MODEL_SUGGESTIONS = [
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
];

function WeeklyGoalBatchPanel({ agentId, defaultModel }) {
  const [runs, setRuns] = useState(null);
  const [activeRun, setActiveRun] = useState(null);
  const [error, setError] = useState(null);
  const [running, setRunning] = useState(false);
  const [expandedMember, setExpandedMember] = useState(null);

  const [count, setCount] = useState(10);
  const [mode, setMode] = useState("hybrid");
  const [model, setModel] = useState(defaultModel || "gemini-3.5-flash-lite");
  const [dryRun, setDryRun] = useState(false);

  useEffect(() => {
    refreshRuns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId]);

  function refreshRuns(selectRunId) {
    listWeeklyGoalRuns(agentId)
      .then((list) => {
        setRuns(list);
        const toSelect = selectRunId
          ? list.find((r) => r.id === selectRunId)
          : list[0];
        if (toSelect) {
          getWeeklyGoalRun(agentId, toSelect.id).then(setActiveRun).catch((err) => setError(err.message));
        }
      })
      .catch((err) => setError(err.message));
  }

  async function handleRunBatch() {
    setRunning(true);
    setError(null);
    setExpandedMember(null);
    try {
      const result = await runWeeklyGoalBatch(agentId, { count, mode, dryRun, model });
      refreshRuns(result.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  }

  const runIndex = runs && activeRun ? runs.findIndex((r) => r.id === activeRun.id) : -1;
  const runNumber = runIndex >= 0 ? runs.length - runIndex : null;

  return (
    <div className="card">
      <h2>Weekly goal batch</h2>
      <div className="sub" style={{ marginBottom: 16 }}>
        Generates this week&apos;s session goals for test members and logs the real token cost of each prompt.
      </div>
      {error && <div className="error-box">{error}</div>}

      <div className="row" style={{ alignItems: "flex-end", flexWrap: "wrap", gap: 16 }}>
        <div>
          <label style={{ margin: "0 0 6px" }}>Members</label>
          <input
            type="text"
            inputMode="numeric"
            style={{ width: 90 }}
            value={count}
            onChange={(e) => setCount(e.target.value.replace(/\D/g, ""))}
          />
        </div>
        <div style={{ flex: 1, minWidth: 260 }}>
          <label style={{ margin: "0 0 6px" }}>Mode</label>
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            {MODE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div style={{ minWidth: 200 }}>
          <label style={{ margin: "0 0 6px" }}>Model</label>
          <input
            type="text"
            list="weekly-goal-model-suggestions"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="gemini-3.5-flash-lite"
          />
          <datalist id="weekly-goal-model-suggestions">
            {MODEL_SUGGESTIONS.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
        <label className="row" style={{ gap: 6, margin: 0 }}>
          <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} style={{ width: "auto" }} />
          <span style={{ fontWeight: 400, fontSize: 13 }}>Dry run (no model calls, estimated tokens)</span>
        </label>
        <button className="btn" onClick={handleRunBatch} disabled={running || !count}>
          {running ? "Running…" : "Run batch"}
        </button>
      </div>

      {runs === null ? (
        <div className="spinner-text" style={{ marginTop: 16 }}>Loading…</div>
      ) : runs.length === 0 && !activeRun ? (
        <div className="empty-state">No runs yet. Run a batch above.</div>
      ) : activeRun ? (
        <div style={{ marginTop: 20 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div className="row">
              <strong>Run #{runNumber ?? activeRun.id}</strong>
              {activeRun.dry_run && <span className="pill inactive">dry run</span>}
              {activeRun.source && (
                <span className="pill inactive">
                  {activeRun.source === "workbook" ? "real test members" : "synthetic"}
                </span>
              )}
              <span className="sub">
                {activeRun.mode} · {activeRun.member_count} members ·{" "}
                {new Date(activeRun.created_at).toLocaleString()}
              </span>
            </div>
            <span className="sub">{activeRun.model}</span>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
              gap: 10,
              margin: "14px 0",
            }}
          >
            <SummaryCard label="Input tokens" value={activeRun.summary.total_input_tokens} sub={`avg ${activeRun.summary.avg_input_tokens} / member`} />
            <SummaryCard label="Output tokens" value={activeRun.summary.total_output_tokens} sub={`avg ${activeRun.summary.avg_output_tokens} / member`} />
            <SummaryCard label="Thinking tokens" value={activeRun.summary.total_thinking_tokens} />
            <SummaryCard label="Total cost" value={formatUsd(activeRun.summary.total_cost_usd)} sub={`${formatUsd(activeRun.summary.cost_per_member_usd)} / member`} />
            {activeRun.summary.total_cost_usd_monthly !== undefined && (
              <SummaryCard
                label="Monthly cost (this run)"
                value={formatUsd(activeRun.summary.total_cost_usd_monthly)}
                sub={`${activeRun.summary.members} members · x4 weeks`}
              />
            )}
            {activeRun.summary.cost_per_100_members_usd_monthly !== undefined && (
              <SummaryCard
                label="100 members"
                value={formatUsd(activeRun.summary.cost_per_100_members_usd_monthly)}
                sub={`/month · ${formatUsd(activeRun.summary.cost_per_100_members_usd)} / week`}
              />
            )}
          </div>

          {activeRun.summary.projections ? (
            <>
              <div className="sub" style={{ marginBottom: 6 }}>
                Projected cost at scale ({activeRun.model}, {activeRun.mode} mode) — weekly / monthly:
              </div>
              <table className="usage-table" style={{ marginBottom: 16 }}>
                <thead>
                  <tr>
                    <th>Members</th>
                    <th>Weekly</th>
                    <th>Monthly</th>
                  </tr>
                </thead>
                <tbody>
                  {activeRun.summary.projections.map((p) => (
                    <tr key={p.members}>
                      <td>{p.members}</td>
                      <td>{formatUsd(p.weekly_usd)}</td>
                      <td>{formatUsd(p.monthly_usd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <div className="sub" style={{ marginBottom: 16 }}>
              This run predates monthly-cost projections — run a new batch to see them.
            </div>
          )}

          <div className="sub" style={{ marginBottom: 12 }}>
            {activeRun.summary.rationale_checked_count > 0 && (
              <>
                Rationale within 30-40 words: {activeRun.summary.rationale_in_range_count}/
                {activeRun.summary.rationale_checked_count} ·{" "}
              </>
            )}
            Over a weekly slot cap: {activeRun.summary.over_cap_count}/{activeRun.summary.members} ·
            {" "}Missing a category: {activeRun.summary.missing_category_count}/{activeRun.summary.members}
            {activeRun.summary.error_count > 0 && (
              <> · <span style={{ color: "var(--red)" }}>Failed: {activeRun.summary.error_count}/{activeRun.summary.members}</span></>
            )}
          </div>

          <table className="usage-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Goal</th>
                {CATEGORY_COLUMNS.map((c) => (
                  <th key={c.key}>{c.label}</th>
                ))}
                <th>In</th>
                <th>Out</th>
                <th>Think</th>
                <th>Cost</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {activeRun.rows.map((row) => (
                <Fragment key={row.member}>
                  <tr>
                    <td>
                      {row.member}
                      {row.error && <span className="pill active" style={{ marginLeft: 6 }}>failed</span>}
                    </td>
                    <td>{row.goal}</td>
                    {CATEGORY_COLUMNS.map((c) => (
                      <td key={c.key}>{row.category_targets[c.key] ?? 0}</td>
                    ))}
                    <td>{row.input_tokens}</td>
                    <td>{row.output_tokens}</td>
                    <td>{row.thinking_tokens}</td>
                    <td>{formatUsd(row.cost_usd)}</td>
                    <td>
                      <button
                        className="btn-link"
                        onClick={() => setExpandedMember(expandedMember === row.member ? null : row.member)}
                      >
                        {row.error ? "Error" : "Prompt & reply"}
                      </button>
                    </td>
                  </tr>
                  {expandedMember === row.member && (
                    <tr>
                      <td colSpan={CATEGORY_COLUMNS.length + 6} style={{ background: "var(--bg-subtle)" }}>
                        {row.error && (
                          <div className="error-box" style={{ marginBottom: 8 }}>{row.error}</div>
                        )}
                        <div style={{ fontSize: 13, marginBottom: 8 }}>
                          <strong>Rationale:</strong> {row.rationale}
                        </div>
                        {row.prompt && (
                          <div style={{ fontSize: 12, fontFamily: "ui-monospace, monospace", whiteSpace: "pre-wrap", marginBottom: 8 }}>
                            <div className="sub" style={{ marginBottom: 4 }}>Prompt</div>
                            {row.prompt}
                          </div>
                        )}
                        {row.reply && (
                          <div style={{ fontSize: 12, fontFamily: "ui-monospace, monospace", whiteSpace: "pre-wrap" }}>
                            <div className="sub" style={{ marginBottom: 4 }}>Reply</div>
                            {row.reply}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function SummaryCard({ label, value, sub }) {
  return (
    <div style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "10px 12px" }}>
      <div className="sub" style={{ marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700 }}>{value}</div>
      {sub && <div className="sub" style={{ marginTop: 2 }}>{sub}</div>}
    </div>
  );
}