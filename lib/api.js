/**
 * Thin fetch wrapper for the FastAPI backend. Every admin call attaches
 * the mock admin token from localStorage as the `authorization` header
 * (swap the login flow for real auth later — this file's callers don't
 * need to change, only login()'s implementation would).
 */

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8010";

export class ApiError extends Error {
  constructor(status, detail) {
    super(typeof detail === "string" ? detail : JSON.stringify(detail));
    this.status = status;
    this.detail = detail;
  }
}

function getToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("admin_token");
}

export function setToken(token) {
  window.localStorage.setItem("admin_token", token);
}

export function clearToken() {
  window.localStorage.removeItem("admin_token");
}

export function isLoggedIn() {
  return !!getToken();
}

async function request(path, { method = "GET", body, isForm = false } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers["authorization"] = `Bearer ${token}`;
  if (!isForm && body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: isForm ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    // no body / not JSON — fine for some responses
  }

  if (!res.ok) {
    // Token expired or rejected: drop it so the pages send you back to login.
    if (res.status === 401) clearToken();
    throw new ApiError(res.status, data?.detail || res.statusText);
  }
  return data;
}

// --- Auth ---
// Signs in with Supabase (email + password) and returns {token}, where token is
// the Supabase access token. The backend accepts it only if the user's
// app_metadata.role is "admin". Needs NEXT_PUBLIC_SUPABASE_URL and
// NEXT_PUBLIC_SUPABASE_ANON_KEY (the anon key is public by design).
// --- Supabase login (DISABLED: moving to Neon + mock login; restore to switch back) ---
// const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
// const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
//
// export async function login(email, password) {
//   if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
//     throw new ApiError(500, "Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY).");
//   }
//   const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
//     method: "POST",
//     headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
//     body: JSON.stringify({ email, password }),
//   });
//   const data = await res.json().catch(() => ({}));
//   if (!res.ok || !data.access_token) {
//     throw new ApiError(res.status, data.error_description || data.msg || "Invalid email or password");
//   }
//   return { token: data.access_token };
// }

// Mock login: POST /auth/login returns {token}. In development the API accepts any
// login unless MOCK_ADMIN_EMAIL / MOCK_ADMIN_PASSWORD are set; production requires them.
export async function login(email, password) {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) {
    throw new ApiError(res.status, data.detail || "Login failed");
  }
  return { token: data.token };
}

// --- Agents ---
export function listAgents() {
  return request("/admin/agents");
}

export function getAgent(agentId) {
  return request(`/admin/agents/${agentId}`);
}

export function createAgent(payload) {
  return request("/admin/agents", { method: "POST", body: payload });
}

// Only system_prompt is actually persisted by the backend (model is
// env/code-controlled, name/description are hardcoded in tribe_app/
// pfc's agent.py) — see routers/admin.py's module docstring on the
// backend. Sending other fields here would silently do nothing, so
// this only ever sends the one field the API honors.
export function updateAgentSystemPrompt(agentId, systemPrompt) {
  return request(`/admin/agents/${agentId}/system-prompt`, {
    method: "PUT",
    body: { system_prompt: systemPrompt },
  });
}

export function resetAgentSystemPrompt(agentId) {
  return request(`/admin/agents/${agentId}/system-prompt`, { method: "DELETE" });
}

// Model switcher — member-goal-setter only (backend 404s for any other
// agentId; see routers/admin.py's module docstring for why).
export function updateAgentModel(agentId, model) {
  return request(`/admin/agents/${agentId}/model`, { method: "PUT", body: { model } });
}

export function resetAgentModel(agentId) {
  return request(`/admin/agents/${agentId}/model`, { method: "DELETE" });
}

export function deleteAgent(agentId) {
  return request(`/admin/agents/${agentId}`, { method: "DELETE" });
}

// --- Knowledge base (scoped to an agent) ---
export function listKbDocs(agentId) {
  return request(`/admin/agents/${agentId}/knowledge-base`);
}

export function uploadKbDoc(agentId, file) {
  const form = new FormData();
  form.append("file", file);
  return request(`/admin/agents/${agentId}/knowledge-base`, {
    method: "POST",
    body: form,
    isForm: true,
  });
}

export function toggleKbDoc(agentId, docId) {
  return request(`/admin/agents/${agentId}/knowledge-base/${docId}/toggle`, { method: "PUT" });
}

export function deleteKbDoc(agentId, docId) {
  return request(`/admin/agents/${agentId}/knowledge-base/${docId}`, { method: "DELETE" });
}

// --- Observability and governance ---
export function getObservability() {
  return request("/admin/observability");
}

export function getGovernance(days = 30) {
  return request(`/admin/governance?days=${days}`);
}

// Saved load test runs (scripts/loadtest.py in profitconnect-ai), newest first.
export function getLoadTests(limit = 20) {
  return request(`/admin/load-tests?limit=${limit}`);
}

export function getPromptVersions(agentId) {
  return request(`/admin/agents/${agentId}/system-prompt/versions`);
}

export function rollbackPrompt(agentId, version) {
  return request(`/admin/agents/${agentId}/system-prompt/rollback`, { method: "POST", body: { version } });
}

// --- Usage ---
export function getGlobalUsage() {
  return request("/admin/usage");
}

export function getAgentUsage(agentId) {
  return request(`/admin/agents/${agentId}/usage`);
}

// --- Test chat ---
// sessionId is optional on the first message (the backend mints one and
// returns it) but must be passed back on every message after that, or
// each call lands in a brand-new session with no memory of the last one
// — multi-turn flows like the booking confirmation gate depend on this.
export function testChat(agentId, message, sessionId) {
  return request(`/admin/agents/${agentId}/test-chat`, {
    method: "POST",
    body: { message, session_id: sessionId || undefined },
  });
}

// --- Coach recommendations (agent slug "coach-recommendations") ---
// Step 1: the backend uses its CRM tools to load this member's context. Returns
// {context, missing, notes, crm_keys, options}; `missing` lists what the CRM
// did not provide so the tester can fill it in by hand.
// facilityId is optional: blank = the API's default facility.
export function loadRecommendationContext(agentId, memberId, planWeek = "next", facilityId = "") {
  return request(`/admin/agents/${agentId}/recommendation/context`, {
    method: "POST",
    body: { member_id: memberId, plan_week: planWeek, facility_id: facilityId || null },
  });
}

// Step 2: generate from the (possibly edited) context. Nothing is stored.
export function generateRecommendation(agentId, context, facilityId = "") {
  const q = facilityId ? `?facility_id=${encodeURIComponent(facilityId)}` : "";
  return request(`/admin/agents/${agentId}/recommendation/generate${q}`, { method: "POST", body: context });
}

// --- Weekly goal batch (member-goal-setter only) ---
export function runWeeklyGoalBatch(agentId, { count, mode, dryRun, model }) {
  return request(`/admin/agents/${agentId}/weekly-goals/run`, {
    method: "POST",
    body: { count, mode, dry_run: dryRun, model },
  });
}

// Form-based alternative to test chat: typed-in values in, one goal out.
export function getWeeklyGoalOptions(agentId) {
  return request(`/admin/agents/${agentId}/weekly-goals/options`);
}

export function generateWeeklyGoal(agentId, { goal, lastWeekSessions, profile, mode, dryRun, model }) {
  return request(`/admin/agents/${agentId}/weekly-goals/generate`, {
    method: "POST",
    body: { goal, last_week_sessions: lastWeekSessions, profile, mode, dry_run: dryRun, model },
  });
}

export function listWeeklyGoalRuns(agentId) {
  return request(`/admin/agents/${agentId}/weekly-goals/runs`);
}

export function getWeeklyGoalRun(agentId, runId) {
  return request(`/admin/agents/${agentId}/weekly-goals/runs/${runId}`);
}