// Agents page (Agent Console): Supabase sign-in, agent list, streaming chat, diff review, Approve -> commit.
// Every agent string is rendered with textContent. The server is the authority on the super_admin role.
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { registerServiceWorker } from "../pwa.ts";
import { t } from "../copy.ts";
import { postSse } from "./sse.ts";
import { diffLines, diffStats, withContext } from "./diff.ts";

type Agent = { name: string; displayName: string; description: string; model: string; modelLabel: string; personality: string;
  skills: string[]; knowledge: { path: string; title: string }[] };
type ProposalView = { id: string; agent: string; title: string; summary: string; status: string; commitSha?: string; commitUrl?: string;
  staleFiles?: string[]; files: { path: string; action: string; before: string | null; after: string | null }[] };
type Msg = { role: "user" | "assistant"; content: string };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const statusEl = $("console-status");
const signin = $("signin");
const app = $("app");
let supabase: SupabaseClient | null = null;
let session: Session | null = null;
let agents: Agent[] = [];
let current: Agent | null = null;
const histories = new Map<string, Msg[]>();
let currentProposal: ProposalView | null = null;
let busy = false;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (className) e.className = className;
  return e;
}
const say = (msg: string) => { statusEl.textContent = msg; };

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const token = session?.access_token ?? "";
  return fetch(path, { ...init, headers: { ...(init.headers ?? {}), authorization: `Bearer ${token}`, ...(init.body ? { "content-type": "application/json" } : {}) } });
}

// ---------- sign-in ----------
function showSignin(error = ""): void {
  app.hidden = true; signin.hidden = false;
  $("signin-error").textContent = error;
}

async function start(): Promise<void> {
  registerServiceWorker();
  if (!__SUPABASE_URL__ || !__SUPABASE_ANON_KEY__) { say(t("console.notConfigured")); return; }
  supabase = createClient(__SUPABASE_URL__, __SUPABASE_ANON_KEY__, {
    auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  supabase.auth.onAuthStateChange((_event, s) => { session = s; });
  const { data } = await supabase.auth.getSession();
  session = data.session;
  if (session) await loadAgents(); else showSignin();
}

$("signin-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!supabase) return;
  const email = ($("email") as HTMLInputElement).value.trim();
  const password = ($("password") as HTMLInputElement).value;
  if (!email || !password) { $("signin-error").textContent = "Enter your email and password."; return; }
  say("Signing in…");
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session) { say(""); showSignin(t("console.signin.failed")); return; }
  session = data.session;
  ($("password") as HTMLInputElement).value = "";
  await loadAgents();
});

$("google").addEventListener("click", async () => {
  if (!supabase) return;
  await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/console/` } });
});

$("signout").addEventListener("click", async () => {
  await supabase?.auth.signOut();
  session = null; agents = []; histories.clear();
  say("Signed out.");
  showSignin();
});

// ---------- agents ----------
async function loadAgents(): Promise<void> {
  say("Loading agents…");
  const res = await api("/api/agents");
  if (res.status === 401) { session = null; say(""); showSignin("Your sign-in has expired. Sign in again."); return; }
  if (res.status === 403) { say(""); signin.hidden = true; app.hidden = true; say(t("console.notAdmin")); showSignoutOnly(); return; }
  if (!res.ok) { say("The agent list couldn't load. Try again in a minute."); return; }
  const body = (await res.json()) as { agents: Agent[]; user: { email: string | null } };
  agents = body.agents;
  signin.hidden = true; app.hidden = false;
  $("who").textContent = body.user.email ? `Signed in as ${body.user.email}` : "Signed in";
  renderAgents();
  say(`${agents.length} agents.`);
}

function showSignoutOnly(): void {
  const b = el("button", t("console.signout"), "button secondary");
  b.type = "button";
  b.addEventListener("click", async () => { await supabase?.auth.signOut(); session = null; b.remove(); say(""); showSignin(); });
  statusEl.after(b);
}

function renderAgents(): void {
  const list = $("agents");
  list.replaceChildren(...agents.map((a) => {
    const li = el("li", undefined, "card agent-card");
    const h = el("h3");
    h.append(el("span", `${a.displayName} · ${a.name}`), el("span", a.modelLabel, "pill"));
    const p = el("p", a.personality);
    const details = el("details");
    const sum = el("summary", `Skills (${a.skills.length}) and knowledge (${a.knowledge.length})`);
    const skills = el("p", a.skills.join(", "), "small muted");
    const kn = el("ul", undefined, "small");
    for (const k of a.knowledge) { const item = el("li", k.title); item.title = k.path; kn.append(item); }
    details.append(sum, el("h4", "Skills"), skills, el("h4", "Knowledge"), kn);
    const btn = el("button", `Chat with ${a.displayName}`, "button secondary");
    btn.type = "button";
    btn.addEventListener("click", () => openChat(a));
    li.append(h, p, details, btn);
    return li;
  }));
}

// ---------- chat ----------
function openChat(a: Agent): void {
  current = a;
  const chat = $("chat");
  chat.hidden = false;
  $("chat-title").textContent = `Chat with ${a.displayName} (${a.name}, ${a.modelLabel})`;
  $("chat-label").textContent = t("console.chat.placeholder", { agent: a.displayName });
  renderHistory();
  ($("chat-input") as HTMLTextAreaElement).focus();
}

function renderHistory(): void {
  const log = $("chat-log");
  const msgs = histories.get(current!.name) ?? [];
  log.replaceChildren(...msgs.map((m) => msgItem(m.role, m.content)));
}

function msgItem(role: string, text: string): HTMLLIElement {
  const li = el("li", text, "msg");
  li.dataset.role = role;
  return li;
}

$("chat-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!current || busy) return;
  const input = $("chat-input") as HTMLTextAreaElement;
  const text = input.value.trim();
  if (!text) return;
  const agent = current;
  const history = histories.get(agent.name) ?? [];
  history.push({ role: "user", content: text });
  histories.set(agent.name, history);
  input.value = "";
  const log = $("chat-log");
  log.append(msgItem("user", text));
  const answer = msgItem("assistant", "");
  log.append(answer);
  const live = $("chat-status");
  live.textContent = t("console.chat.thinking", { agent: agent.displayName });
  busy = true; ($("chat-send") as HTMLButtonElement).disabled = true;
  let full = "";
  try {
    await postSse("/api/agents/chat", session?.access_token ?? "", { agent: agent.name, messages: history.slice(-20) }, {
      onEvent(event, data) {
        if (event === "text" && typeof data?.delta === "string") { full += data.delta; answer.textContent = full; }
        else if (event === "tool" && typeof data?.status === "string") answer.before(msgItem("tool", data.status));
        else if (event === "proposal") log.append(proposalCard(data as ProposalView));
        else if (event === "notice" && typeof data?.message === "string") log.append(msgItem("tool", data.message));
        else if (event === "error" && typeof data?.message === "string") log.append(msgItem("tool", data.message));
      },
    });
    live.textContent = t("console.chat.done", { agent: agent.displayName });
  } catch (err) {
    const status = (err as { status?: number }).status;
    const detail = (err as { detail?: { detail?: string } }).detail?.detail;
    const msg = status === 429 && detail ? detail : status === 401 ? "Your sign-in has expired. Sign in again." : t("console.chat.error");
    log.append(msgItem("tool", msg));
    live.textContent = msg;
  } finally {
    if (full) history.push({ role: "assistant", content: full });
    else { answer.remove(); history.pop(); }
    busy = false; ($("chat-send") as HTMLButtonElement).disabled = false;
  }
});

// ---------- proposals ----------
function proposalCard(p: ProposalView): HTMLLIElement {
  const li = el("li", undefined, "card");
  li.append(el("h3", p.title), el("p", `${p.agent} · ${(p.files.length === 1 ? t("console.proposal.file") : t("console.proposal.files", { n: p.files.length }))}`, "small muted"), el("p", p.summary));
  const b = el("button", t("console.proposal.review"), "button");
  b.type = "button";
  b.addEventListener("click", () => void openReview(p.id));
  li.append(b);
  return li;
}

async function openReview(id: string): Promise<void> {
  const res = await api(`/api/proposals/${encodeURIComponent(id)}`);
  if (!res.ok) { say("That proposal couldn't load."); return; }
  currentProposal = ((await res.json()) as { proposal: ProposalView }).proposal;
  const p = currentProposal;
  $("review-title").textContent = `Review changes: ${p.title}`;
  $("review-summary").textContent = p.summary;
  const files = $("review-files");
  files.replaceChildren(...p.files.map((f) => {
    const lines = diffLines(f.before, f.after);
    const st = diffStats(lines);
    const wrap = el("section");
    wrap.append(el("h3", `${f.path} (${f.action}, +${st.added} −${st.removed})`));
    const ol = el("ol", undefined, "diff");
    ol.setAttribute("aria-label", `Changes to ${f.path}`);
    ol.tabIndex = 0;   // scrollable region must be reachable by keyboard (WCAG 2.1.1)
    for (const l of withContext(lines)) {
      const marker = l.op === "add" ? "+" : l.op === "del" ? "−" : l.op === "hunk" ? "" : " ";
      const no = "oldNo" in l ? String(l.op === "add" ? l.newNo : l.oldNo).padStart(4) : "    ";
      const li = el("li", l.op === "hunk" ? l.text : `${no} ${marker} ${l.text}`);
      li.dataset.op = l.op;
      if (l.op === "add") li.setAttribute("aria-label", `Added line ${l.newNo}: ${l.text}`);
      if (l.op === "del") li.setAttribute("aria-label", `Removed line ${l.oldNo}: ${l.text}`);
      ol.append(li);
    }
    wrap.append(ol);
    return wrap;
  }));
  const pending = p.status === "pending";
  ($("approve") as HTMLButtonElement).disabled = !pending;
  ($("reject") as HTMLButtonElement).disabled = !pending;
  $("review-status").textContent = pending ? "" : `Status: ${p.status}.`;
  ($("review") as HTMLDialogElement).showModal();
}

$("review-close").addEventListener("click", () => ($("review") as HTMLDialogElement).close());
$("approve").addEventListener("click", () => {
  if (!currentProposal) return;
  $("confirm-title").textContent = t("console.approve.title", { title: currentProposal.title });
  ($("confirm") as HTMLDialogElement).showModal();
});
$("confirm-no").addEventListener("click", () => ($("confirm") as HTMLDialogElement).close());
$("confirm-yes").addEventListener("click", async () => {
  const p = currentProposal; if (!p) return;
  const yes = $("confirm-yes") as HTMLButtonElement;
  yes.disabled = true;
  ($("confirm") as HTMLDialogElement).close();
  ($("approve") as HTMLButtonElement).disabled = true; ($("reject") as HTMLButtonElement).disabled = true;
  const st = $("review-status");
  st.textContent = t("console.approve.working");
  try {
    const res = await api(`/api/proposals/${encodeURIComponent(p.id)}/approve`, { method: "POST", body: "{}" });
    const body = await res.json().catch(() => ({})) as { proposal?: ProposalView };
    if (res.ok && body.proposal?.commitSha) {
      st.replaceChildren(document.createTextNode(t("console.approve.done", { sha: body.proposal.commitSha.slice(0, 7) }) + " "));
      if (body.proposal.commitUrl?.startsWith("https://github.com/")) {
        const a = el("a", "View commit"); a.href = body.proposal.commitUrl; a.rel = "noopener"; st.append(a);
      }
      currentProposal = body.proposal;
    } else if (body.proposal?.status === "stale") {
      st.textContent = t("console.approve.stale", { files: body.proposal.staleFiles?.join(", ") || "main" });
    } else {
      st.textContent = t("console.approve.failed");
      if (res.status === 502) { ($("approve") as HTMLButtonElement).disabled = false; ($("reject") as HTMLButtonElement).disabled = false; }
    }
  } catch {
    st.textContent = t("console.approve.failed");
  } finally { yes.disabled = false; }
});
$("reject").addEventListener("click", async () => {
  const p = currentProposal; if (!p) return;
  const res = await api(`/api/proposals/${encodeURIComponent(p.id)}/reject`, { method: "POST", body: "{}" });
  $("review-status").textContent = res.ok ? t("console.rejected") : "That didn't work. Try again.";
  if (res.ok) { ($("approve") as HTMLButtonElement).disabled = true; ($("reject") as HTMLButtonElement).disabled = true; }
});

void start();
