// Agents page (Agent Console): Supabase sign-in, agent list, streaming chat, diff review, Approve -> commit.
// Every agent string is rendered with textContent. The server is the authority on the super_admin role.
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { registerServiceWorker, setupNavFocus } from "../pwa.ts";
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

const RETURN_KEY = "beachday.console.returnProposal";   // proposal id to reopen after a step-up sign-in (not a secret)
const input = (id: string) => $<HTMLInputElement>(id);
const dialog = (id: string) => $<HTMLDialogElement>(id);
const button = (id: string) => $<HTMLButtonElement>(id);

function closeDialogs(): void {
  for (const id of ["confirm", "review"]) { const d = dialog(id); if (d.open) d.close(); }
}

// ---------- sign-in ----------
function clearInvalid(): void {
  for (const id of ["email", "password"]) { input(id).removeAttribute("aria-invalid"); input(id).removeAttribute("aria-describedby"); }
}
/** Show the form. `invalid` lists the fields to flag; focus moves to the first one. */
function showSignin(error = "", invalid: string[] = [], focusEmail = false): void {
  app.hidden = true; $("not-admin").hidden = true; signin.hidden = false;
  $("signin-error").textContent = error;
  clearInvalid();
  for (const id of invalid) { input(id).setAttribute("aria-invalid", "true"); input(id).setAttribute("aria-describedby", "signin-error"); }
  if (invalid[0]) input(invalid[0]).focus();
  else if (focusEmail) input("email").focus();   // reauth, expiry, sign-out: the control that had focus is gone (WCAG 2.4.3)
}
function setSigningIn(on: boolean): void {
  button("google").disabled = on;
  ($("signin-form").querySelector("button[type=submit]") as HTMLButtonElement).disabled = on;
}
/** The server said 401: close the dialogs and ask the user to sign in again. */
function expireSession(message = t("console.signin.expired")): void {
  closeDialogs();
  session = null; say("");
  showSignin(message, [], true);
}
/** Forget the "come back to this proposal" hint so a later sign-in doesn't reopen an old one. */
function clearReturn(): void { try { sessionStorage.removeItem(RETURN_KEY); } catch { /* ignore */ } }

async function start(): Promise<void> {
  registerServiceWorker();
  setupNavFocus();
  if (!__SUPABASE_URL__ || !__SUPABASE_ANON_KEY__) { say(t("console.notConfigured")); return; }
  supabase = createClient(__SUPABASE_URL__, __SUPABASE_ANON_KEY__, {
    // sessionStorage keeps the token in this tab only (security-engineer, Vera).
    auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: window.sessionStorage },
  });
  supabase.auth.onAuthStateChange((_event, s) => { session = s; });
  const { data } = await supabase.auth.getSession();
  session = data.session;
  if (session) { await loadAgents(); await reopenAfterReauth(); } else showSignin();
}

/** After a step-up sign-in, go back to the same proposal. The user presses Approve again; we never retry for them (D3). */
async function reopenAfterReauth(): Promise<void> {
  let id: string | null = null;
  try { id = sessionStorage.getItem(RETURN_KEY); sessionStorage.removeItem(RETURN_KEY); } catch { /* ignore */ }
  if (id && !app.hidden) await openReview(id);
}

$("signin-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!supabase) return;
  const email = input("email").value.trim();
  const password = input("password").value;
  const missing = [...(email ? [] : ["email"]), ...(password ? [] : ["password"])];
  if (missing.length) { showSignin(t("console.signin.missing"), missing); return; }
  clearInvalid();
  $("signin-error").textContent = "";
  setSigningIn(true);
  say(t("console.signin.working"));
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) { say(""); showSignin(t("console.signin.failed"), ["email", "password"]); return; }
    session = data.session;
    input("password").value = "";
    await loadAgents();
    await reopenAfterReauth();
  } catch {
    say(""); showSignin(t("console.signin.failed"), ["email", "password"]);
  } finally { setSigningIn(false); }
});

$("google").addEventListener("click", async () => {
  if (!supabase) return;
  setSigningIn(true);
  say(t("console.signin.working"));
  try {
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/console/` } });
    if (error) { say(""); showSignin(t("console.signin.googleFailed")); setSigningIn(false); }
    // On success the browser leaves for Google; the buttons stay disabled until the page reloads.
  } catch {
    say(""); showSignin(t("console.signin.googleFailed")); setSigningIn(false);
  }
});

$("signout").addEventListener("click", async () => {
  await supabase?.auth.signOut();
  session = null; agents = []; histories.clear(); clearReturn();
  say(t("console.signedOut"));
  showSignin("", [], true);
});

// ---------- agents ----------
async function loadAgents(): Promise<void> {
  say(t("console.agents.loading"));
  let res: Response;
  try { res = await api("/api/agents"); } catch { say(t("console.agents.error")); return; }
  if (res.status === 401) { expireSession(); return; }
  if (res.status === 403) { say(""); showNotAdmin(); return; }
  if (!res.ok) { say(t("console.agents.error")); return; }
  const body = (await res.json()) as { agents: Agent[]; user: { email: string | null } };
  agents = body.agents;
  signin.hidden = true; $("not-admin").hidden = true; app.hidden = false;
  $("who").textContent = body.user.email ? `Signed in as ${body.user.email}` : "Signed in";
  renderAgents();
  say(agents.length ? t("console.agents.count", { n: agents.length }) : t("console.agents.empty"));
}

let signoutOnly: HTMLButtonElement | null = null;
/** Signed in but not a super_admin: a visible alert with one Sign out button (created once, removed after sign-out). */
function showNotAdmin(): void {
  signin.hidden = true; app.hidden = true;
  if (!signoutOnly) {
    const b = el("button", t("console.signout"), "button secondary");
    b.type = "button";
    b.addEventListener("click", async () => {
      await supabase?.auth.signOut();
      session = null; b.remove(); signoutOnly = null; clearReturn();
      say(t("console.signedOut"));
      showSignin("", [], true);
    });
    signoutOnly = b;
    $("not-admin-actions").append(b);
  }
  $("not-admin").hidden = false;                       // 1. show the section first
  $("not-admin-text").textContent = t("console.notAdmin");   // 2. then set the alert text so it fires
  $("not-admin-title").textContent = t("console.notAdmin.heading");
  $("not-admin-title").focus();                        // 3. the submit button that had focus is hidden now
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

/** One chat line: a visually hidden speaker label (WCAG 1.3.1), then the text in its own span. */
function msgItem(role: string, text: string, who = current?.displayName ?? ""): HTMLLIElement {
  const li = el("li", undefined, "msg");
  li.dataset.role = role;
  const prefix = role === "user" ? "You:" : role === "assistant" ? `${who}:` : "Note:";
  li.append(el("span", `${prefix} `, "visually-hidden"), el("span", text, "msg-text"));
  return li;
}
const setMsgText = (li: HTMLElement, text: string): void => { const b = li.querySelector(".msg-text"); if (b) b.textContent = text; };

async function sendMessage(text: string): Promise<void> {
  if (!current || busy) return;
  const agent = current;
  const history = histories.get(agent.name) ?? [];
  history.push({ role: "user", content: text });
  histories.set(agent.name, history);
  const log = $("chat-log");
  log.append(msgItem("user", text));
  const answer = msgItem("assistant", "");
  log.append(answer);
  const live = $("chat-status");
  live.textContent = t("console.chat.thinking", { agent: agent.displayName });
  $("chat-continue").hidden = true;
  busy = true; button("chat-send").disabled = true; button("chat-continue").disabled = true;
  let full = "";
  let expired = false;
  let announced = false;
  try {
    await postSse("/api/agents/chat", session?.access_token ?? "", { agent: agent.name, messages: history.slice(-20) }, {
      onEvent(event, data) {
        if (event === "text" && typeof data?.delta === "string") { full += data.delta; setMsgText(answer, full); }
        else if (event === "discard") {
          // The withdrawn text must not stay on screen or in the history.
          full = ""; setMsgText(answer, "");
          const note = t("console.chat.discarded");
          answer.before(msgItem("tool", note));
          live.textContent = note; announced = true;   // no answer follows a withdrawal, so "done" is never announced
        }
        else if (event === "continue") {
          const note = t("console.chat.continue");
          log.append(msgItem("tool", note));
          live.textContent = note; announced = true;
          $("chat-continue").hidden = false;   // one tap sends "continue"; never sent automatically
        }
        else if (event === "tool" && typeof data?.status === "string") answer.before(msgItem("tool", data.status));
        else if (event === "proposal") log.append(proposalCard(data as ProposalView));
        else if (event === "notice" && typeof data?.message === "string") { log.append(msgItem("tool", data.message)); live.textContent = data.message; }
        else if (event === "error" && typeof data?.message === "string") log.append(msgItem("tool", data.message));
      },
    });
    if (!announced) live.textContent = t("console.chat.done", { agent: agent.displayName });
  } catch (err) {
    const status = (err as { status?: number }).status;
    const detail = (err as { detail?: { detail?: string } }).detail?.detail;
    if (status === 401) { expired = true; live.textContent = ""; }
    else {
      const msg = status === 429 && detail ? detail : t("console.chat.error");
      log.append(msgItem("tool", msg));
      live.textContent = msg;
    }
  } finally {
    if (full) history.push({ role: "assistant", content: full });
    else { answer.remove(); history.pop(); }
    busy = false; button("chat-send").disabled = false; button("chat-continue").disabled = false;
    if (expired) expireSession();
  }
}

$("chat-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const box = $<HTMLTextAreaElement>("chat-input");
  const text = box.value.trim();
  if (!text) return;
  box.value = "";
  box.focus();   // Send is disabled while streaming; keep focus where typing continues
  void sendMessage(text);
});
$("chat-continue").textContent = t("console.chat.continueButton");
$("chat-continue").addEventListener("click", () => {
  $("chat-input").focus();   // the Continue button is hidden by sendMessage: move focus first
  void sendMessage("continue");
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

/** GET one proposal. Returns null when it couldn't be read; a 401 closes the dialogs and shows sign-in. */
async function fetchProposal(id: string): Promise<ProposalView | null> {
  let res: Response;
  try { res = await api(`/api/proposals/${encodeURIComponent(id)}`); } catch { return null; }
  if (res.status === 401) { expireSession(); return null; }
  if (!res.ok) return null;
  return ((await res.json().catch(() => null)) as { proposal?: ProposalView } | null)?.proposal ?? null;
}

function setActions(enabled: boolean): void {
  button("approve").disabled = !enabled; button("reject").disabled = !enabled;
  // A disabled button can't keep focus, so move it to Close.
  if (!enabled && dialog("review").open) $("review-close").focus();
}

function showCommitted(p: ProposalView): void {
  const st = $("review-status");
  st.replaceChildren(document.createTextNode(t("console.approve.done", { sha: (p.commitSha ?? "").slice(0, 7) }) + " "));
  if (p.commitUrl?.startsWith("https://github.com/")) {
    const a = el("a", "View commit"); a.href = p.commitUrl; a.rel = "noopener"; st.append(a);
  }
}

/** Real status of a proposal: pending, approving, committed (with SHA), stale, rejected. */
function showStatus(p: ProposalView): void {
  const st = $("review-status");
  $("review-reload").hidden = true;
  if (p.status === "committed" && p.commitSha) showCommitted(p);
  else if (p.status === "stale") st.textContent = t("console.approve.stale", { files: p.staleFiles?.join(", ") || "main" });
  else if (p.status === "approving") { st.textContent = t("console.approve.inProgress"); $("review-reload").hidden = false; }
  else if (p.status === "rejected") st.textContent = t("console.rejected");
  else if (p.status === "pending") st.textContent = "";
  else st.textContent = `Status: ${p.status}.`;
  setActions(p.status === "pending");
}

async function openReview(id: string): Promise<void> {
  const p = await fetchProposal(id);
  if (!p) { if (!signin.hidden) return; say(t("console.proposal.loadFailed")); return; }
  currentProposal = p;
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
  const review = dialog("review");
  if (!review.open) review.showModal();
  showStatus(p);
}

$("review-close").addEventListener("click", () => dialog("review").close());
$("approve").addEventListener("click", () => {
  if (!currentProposal) return;
  $("confirm-title").textContent = t("console.approve.title", { title: currentProposal.title });
  $("confirm-body").textContent = t("console.approve.body");
  dialog("confirm").showModal();   // #confirm-no has autofocus: Cancel is the default
  $("confirm-no").focus();         // older Safari ignores autofocus inside <dialog>
});
$("confirm-no").addEventListener("click", () => dialog("confirm").close());
$("confirm-yes").addEventListener("click", async () => {
  const p = currentProposal; if (!p) return;
  const yes = button("confirm-yes");
  yes.disabled = true;
  dialog("confirm").close();
  setActions(false);
  const st = $("review-status");
  st.textContent = t("console.approve.working");
  try {
    const res = await api(`/api/proposals/${encodeURIComponent(p.id)}/approve`, { method: "POST", body: "{}" });
    const body = await res.json().catch(() => ({})) as { proposal?: ProposalView; error?: string };
    if (res.ok && body.proposal?.commitSha) {
      currentProposal = body.proposal;
      showCommitted(body.proposal);
    } else if (res.status === 401 && body.error === "reauth_required") {
      // Step-up: sign in again, come back to this proposal, and let the user press Approve (never auto-retry, D3).
      try { sessionStorage.setItem(RETURN_KEY, p.id); } catch { /* ignore */ }
      closeDialogs(); say("");
      showSignin(t("console.approve.reauth"), [], true);
    } else if (res.status === 401) {
      expireSession();
    } else if (res.status === 409 && body.error === "already_handled") {
      // Another tab or an earlier click owns it. Show the real status (SHA if committed); if still approving, offer Reload.
      st.textContent = t("console.approve.inProgress");
      await reloadProposal(p.id, t("console.approve.inProgress"), t("console.approve.inProgress"));
    } else if (res.status >= 500 && !(typeof body.error === "string" && NOTHING_HAPPENED.has(body.error))) {
      // 504, a gateway page, commit_unknown or any 5xx we can't name: the commit may have landed. Never claim "main is unchanged".
      st.textContent = t("console.approve.unknown");
      await reloadProposal(p.id);
    } else if (body.proposal) {
      // stale, not_pending, ...: the server sent the real state.
      currentProposal = body.proposal;
      showStatus(body.proposal);
    } else {
      // 400, 403, 429, 410, 422 or a known "rejected before GitHub" code: nothing happened. Re-read; Approve and Reject come back if still pending.
      st.textContent = t("console.approve.failed");
      await reloadProposal(p.id, t("console.approve.failed"));
    }
  } catch {
    // Lost the connection: the commit may have happened. Say so, then read the real status before allowing a retry.
    st.textContent = t("console.approve.unknown");
    await reloadProposal(p.id);
  } finally { yes.disabled = false; }
});
/** Server error codes that mean GitHub was not changed: commit_failed (claim reset) and unavailable (503, config or auth, before any GitHub call). */
const NOTHING_HAPPENED = new Set(["commit_failed", "unavailable"]);
/** Re-read the proposal. If that fails too, offer "Reload proposal" instead of leaving the buttons disabled. */
async function reloadProposal(id: string, unreachableText = t("console.approve.unknown"), pendingText = t("console.approve.failed")): Promise<void> {
  const st = $("review-status");
  const reload = button("review-reload");
  reload.disabled = true;
  const fresh = await fetchProposal(id);
  reload.disabled = false;
  if (fresh) {
    currentProposal = fresh;
    showStatus(fresh);   // hides the Reload button
    if (fresh.status === "pending") st.textContent = pendingText;
  } else if (!signin.hidden) {
    reload.hidden = true;   // session expired: the sign-in form is showing
  } else {
    st.textContent = unreachableText;
    reload.hidden = false;
    if (dialog("review").open) reload.focus();
  }
}
$("review-reload").textContent = t("console.proposal.reload");
$("review-reload").addEventListener("click", () => { if (currentProposal) void reloadProposal(currentProposal.id); });
$("reject").addEventListener("click", async () => {
  const p = currentProposal; if (!p) return;
  let res: Response;
  try { res = await api(`/api/proposals/${encodeURIComponent(p.id)}/reject`, { method: "POST", body: "{}" }); }
  catch { $("review-status").textContent = t("console.reject.failed"); return; }
  if (res.status === 401) { expireSession(); return; }
  $("review-status").textContent = res.ok ? t("console.rejected") : t("console.reject.failed");
  if (res.ok) setActions(false);
});

void start();
