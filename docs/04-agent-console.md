# 4. Agent Console: design, Claude API and security

The deployed app gets a private page, `/console/` ("Agents" in the header), protected by **Supabase sign-in with the `super_admin` role** ([D7](decisions.md); this replaced the original password gate), that:

1. lists every agent in `.claude/agents` with its **name, model and personality**;
2. lets the user **chat** with any agent (Claude API called only from a Netlify Function, key in an environment variable);
3. lets an agent **propose code changes**, which are committed to GitHub **only after the user clicks Approve**; the commit triggers a Netlify redeploy.

---

## 4.1 Agent definitions (`.claude/agents/*.md`)

Claude Code subagents are Markdown files with YAML frontmatter; the body is the system prompt ([Claude Code docs](https://code.claude.com/docs/en/sub-agents)):

```markdown
---
name: code-reviewer
description: Reviews code for quality and best practices
tools: Read, Glob, Grep
model: sonnet
---

You are a code reviewer. When invoked, analyze the code and provide
specific, actionable feedback on quality, security, and best practices.
```

- **Required:** `name`, `description`. Optional fields include `tools`, `disallowedTools`, `model`, `permissionMode`, `maxTurns`, `skills`, `mcpServers`, `hooks`, `memory`, `effort`, `color`, `initialPrompt`, and others.
- `model` accepts an alias (`sonnet`, `opus`, `haiku`, `fable`), a full model ID (e.g. `claude-opus-5-5`) or `inherit`.
- There is **no `personality` field.** Convention for this project: start each body with a `## Personality` section (2–4 sentences). The build script extracts that section for the card; if missing, it falls back to `description`. Do **not** invent custom frontmatter keys; Claude Code may not tolerate them in future versions.

### Skills in the console

Agents list their project skills in the `skills:` field. Claude Code injects the full text of those skills into the subagent at startup. To give agents the same knowledge in the console, the build script appends each listed `.claude/skills/<name>/SKILL.md` body (without frontmatter) to that agent's system prompt in `agents-prompts.json`. Prompt caching keeps the repeated cost low.

### Build-time manifest

`scripts/build-agents.mjs` runs during `npm run build`:

1. Glob `.claude/agents/*.md`, parse frontmatter (e.g. `gray-matter`), validate with a schema (name matches `^[a-z0-9-]+$`, description non-empty).
2. Resolve `model` to an API model ID: `opus` → `claude-opus-5-5`, `sonnet` → `claude-sonnet-5-5`, `haiku` → `claude-haiku-5-5`, `fable` → `claude-fable-5-2`, `inherit`/missing → `claude-opus-5-5` (project default). Full IDs pass through if they are on an allow-list of known models.
3. Write both outputs to `netlify/lib/_generated/` (outside the functions directory so Netlify never mistakes them for functions; bundled into functions, **not** into `dist/`, so even the agent list is only served to a logged-in console session by `/api/agents`):
   - `agents.json`: `[{ name, displayName, description, model, modelLabel, personality, color, skills, knowledge }]` (`knowledge` = titles and paths of `knowledge/<name>/docs/*`).
   - `agents-prompts.json`: `{ name → systemPrompt }` = agent body + preloaded skills + the agent's `knowledge/<name>/` folder (≤ 90,000 characters; the rest is listed so the agent can `read_file` it). Never sent to the browser.

Because agents are read at build time, an approved change to `.claude/agents/*` shows up after the redeploy, which keeps the console consistent with the deployed code.

**Note:** Claude Code's own `tools` list (Read, Bash…) does not apply in the web console. In the console every agent gets the same small, server-defined tool set (§4.3).

---

## 4.2 Claude API usage (from Netlify Functions)

Language: **TypeScript** with the official SDK `@anthropic-ai/sdk`. Key facts (Claude API docs and SDK reference):

- `POST /v1/messages` with headers `x-api-key`, `anthropic-version`, `content-type`; required body `model`, `max_tokens`, `messages`. The SDK handles headers and reads `ANTHROPIC_API_KEY` from the environment.
- `stop_reason` values: `end_turn`, `max_tokens`, `stop_sequence`, `tool_use`, `pause_turn`, `refusal`, `model_context_window_exceeded`. **Check `stop_reason` before reading `content`.**
- **Default model:** `claude-opus-5-5` ($4 / $20 per million input/output tokens, 1M context). Cheaper per-agent options: `claude-sonnet-5-5` ($2/$10), `claude-haiku-5-5` ($0.10/$0.50).
- **Thinking:** use `thinking: { type: "adaptive" }`. On Opus 5.5 thinking cannot be disabled; control depth and cost with `output_config: { effort: "low" | "medium" | "high" | "xhigh" | "max" }`. Opus 5.5 defaults to `medium`; set it explicitly (`low` for chat, `high` for code proposals).
- **Forced tool choice is rejected** on Opus 5.5 / Sonnet 5.5 (`tool_choice: {type: "any" | "tool"}` → 400). Use `tool_choice: { type: "auto" }`, `strict: true` on tool definitions, and say in the system prompt when to call the tool.
- **No assistant prefill** on current models (400).
- **Refusals:** a request can end with `stop_reason: "refusal"`. For Opus 5.5 / Sonnet 5.5 (and Fable 5.2), enable server-side fallbacks with the beta `server-side-fallback-2026-07-01` and `fallbacks: "default"`. **Haiku 5.5 has no server-side fallback:** with `fallbacks: "default"` a declined request stays declined, and a list of fallback models returns 400. Still show a clear message if the final result is a refusal. On a stream, a fallback continues *on the same stream* from the partial output, and "nothing you have already received is invalidated"; only a final `refusal` makes partial output invalid ([refusals and fallback guide](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback), read 2026-12-01).
- **Streaming:** `client.messages.stream({...})`, iterate events (`text_delta`) and call `await stream.finalMessage()` at the end. Use streaming for anything that may be long.
- **Prompt caching:** put the agent's system prompt (and the project context file list) before a `cache_control` breakpoint; repeated chats with the same agent then pay cache-read prices.
- **Errors:** catch typed SDK errors most-specific-first (`RateLimitError` → retry after `retry-after`; `APIStatusError` 5xx → retry once; 4xx → show error).

### Chat endpoint sketch (`netlify/functions/agents-chat.mts`)

```ts
import Anthropic from "@anthropic-ai/sdk";
import type { Config, Context } from "@netlify/functions";
import { requireSession, checkQuota } from "../lib/auth";
import prompts from "./_generated/agents-prompts.json";
import agents from "./_generated/agents.json";
import { TOOLS } from "../lib/agent-tools";

const client = new Anthropic(); // reads ANTHROPIC_API_KEY

export default async (req: Request, context: Context) => {
  const session = await requireSession(req);            // 401 if missing/invalid
  await checkQuota(session, context.ip);                 // 429 if over budget
  const { agent, messages } = await parseAndValidate(req); // size + shape limits
  const def = agents.find((a) => a.name === agent);
  if (!def) return new Response("Unknown agent", { status: 404 });

  const stream = client.messages.stream({
    model: def.model,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "low" },
    system: [{ type: "text", text: prompts[agent], cache_control: { type: "ephemeral" } }],
    tools: TOOLS,                // read_file, list_files, propose_change (§4.3)
    messages,
  });

  // Re-emit only text deltas + tool status as SSE; never forward raw API errors.
  return new Response(toSSE(stream), {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store" },
  });
};

export const config: Config = {
  path: "/api/agents/chat",
  method: "POST",
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
```

(Design sketch. The implemented version is `netlify/functions/agents-chat.mts` + `netlify/lib/chat.ts`: `requireAdmin` (Supabase JWT, D7) replaces `requireSession`, and it is tested against a mock Claude API in `tests/functions/console.test.ts`.)

### As built (`netlify/lib/chat.ts`, `netlify/lib/cost.ts`; checked against the code 2026-12-01)

**Order of checks** in `agents-chat.mts`: method → `originAllowed` → `requireAdmin` → `ANTHROPIC_API_KEY` present → body ≤ 200 KB and `parseChatBody` (≤ 20 messages × 8,000 characters, last message from the user) → known agent → `checkChatQuota`.

**SSE events** (the contract with `src/console/main.ts`):

| Event | Data | When |
|---|---|---|
| `text` | `{ delta }` | Answer text. Thinking is never forwarded. |
| `tool` | `{ name, status }` | Tool progress label ("Reading src/…"). |
| `proposal` | `publicProposal()` | A proposal was stored. |
| `discard` | `{}` | The round ended with a **final** `stop_reason: "refusal"`. The client drops the text of the current answer. A `notice` follows; no further answer follows in this turn. |
| `notice` | `{ message }` | Refusal, `max_tokens`, context window exceeded, or the 4-round cap. |
| `continue` | `{ message }` | The 50 s turn budget (`UPSTREAM_BUDGET_MS`) ran out. The client may send a follow-up to continue. Sent **instead of** `error`. |
| `error` | `{ message }` | Generic failure; never upstream detail. |
| `done` | `{ ok: true }` | Normal end of turn. Not sent after `continue` or `error`. |

**Refusals and fallback.**
- `requestFor()` adds `betas: ["server-side-fallback-2026-07-01"]` and `fallbacks: "default"` only for `claude-opus-5-5`, `claude-sonnet-5-5` and `claude-fable-5-2` (`FALLBACK_MODELS`). Haiku agents get no fallback.
- A successful server-side fallback is invisible to the client: the fallback model's text keeps streaming as `text` after the declined model's partial text, as the guide describes. The server does **not** send `discard` at the hand-over.
- `discard` + `notice` are sent only when the final message's `stop_reason` is `refusal` (the whole chain declined, or a Haiku agent declined).
- When the assistant turn is sent back for the next tool round, `echoContent()` drops thinking, redacted thinking, connector text and `tool_use` blocks that come before the last `fallback` block, as the guide's "Continuing the conversation" section requires.

**Spend and quotas.**
- Each round is charged with `costUsd(model, usage)`. When `usage.iterations` is present (server-side fallback), each attempt is priced at its own model's rates and summed; otherwise the top-level usage is priced. Unknown models are charged at the highest known price.
- A round aborted before `finalMessage()` (timeout, client gone, upstream error) is still charged by `abortedRoundUsage()`: the input counts from the `message_start` snapshot when there is one, else history length ÷ 3 + 25,000 tokens; output is the larger of the snapshot and streamed characters ÷ 3 + 2,000 tokens. This is an estimate that errs high.
- `recordSpend()` runs in `finally`, so every turn adds to `ratelimit` `spend-microusd/{day}` (site-wide USD) and `tokens/{userId}/{day}` (per user).
- `checkChatQuota()` refuses a new turn (429 with a plain-language `detail`) when the site-wide daily USD budget (`AGENT_DAILY_BUDGET_USD`, default 5) is spent, when the user has used **5,000,000 tokens** today, or after the user's **200th chat** today. Days are UTC.
- The token cap is checked before a turn, not during one, so one turn can overshoot it by at most one turn's usage.

**Time budget.**
- One `AbortController` covers the whole turn: it fires at 50 s or when the browser disconnects. Its signal goes to every Claude round **and** to the GitHub calls made by tools, and each GitHub call also has its own 8 s timeout (`GITHUB_TIMEOUT_MS`). That keeps a turn well inside Netlify's 60 s stop ([ADR 0003](adr/0003-bounded-streaming-chat-no-background-jobs.md)).
- On timeout the server sends `continue`. Tool results from the cut-off turn are not kept (history is client-side text only), so the agent may re-read files.

### Why not Managed Agents?

Anthropic also offers **Managed Agents** (hosted agent loop + sandbox, beta, billed per session runtime). It is not needed here: our agents only read files and propose patches, the loop is short, and the commit step must run on our side behind the Approve button. Use the plain **Messages API with a manual tool loop** in the function. Revisit if agents ever need to run tests or builds before proposing.

---

## 4.3 Agent tools (server-defined, same for all agents)

| Tool | Input (strict JSON schema) | Behaviour |
|---|---|---|
| `list_files` | `{ prefix: string }` | Lists repo paths (from the GitHub tree at the deployed commit) under an allowed prefix |
| `read_file` | `{ path: string }` | Returns file content from GitHub at `GITHUB_BRANCH`. Read allow-list is wider than write allow-list but **excludes** secrets-bearing or irrelevant paths (`.env*`, `node_modules/`) |
| `propose_change` | `{ title: string, summary: string, files: [{ path, action: "create" \| "update" \| "delete", content? }] }` | **Does not write to GitHub.** Validates against the write allow-list, stores a proposal in Blobs, returns `proposalId`. The UI renders a diff with Approve / Reject |

Tool results are data, not instructions: file contents can contain text that tries to steer the agent (prompt injection). The defence is structural: the model can only *propose*; a human approves; the server re-validates everything at approval time.

---

## 4.4 Proposal → Approve → Commit → Redeploy

```
Agent calls propose_change
  → server validates (allow-list, size, count, path normalisation)
  → store proposals/{id} = { agent, files (with before/after), baseCommitSha, status: "pending", createdAt, createdBy }
  → UI shows unified diff (computed against baseCommitSha)
User clicks Approve (POST /api/proposals/{id}/approve)
  → originAllowed (Fetch Metadata + Origin) → requireRecentAdmin (signed in ≤ 15 min ago, §4.5)
  → if status is "approving" for > 2 min: stuck-approve recovery (below)
  → status must be "pending"; older than 24 h → "expired" (410)
  → server re-validates proposal (never trust the stored copy blindly)
  → pending → approving (+ approvingAt) by ETag compare-and-set: single use
  → GitHub: get ref heads/main → if head ≠ baseCommitSha, read each proposed file at head and
    compare with the stored `before` text; any difference → "stale" (409, staleFiles)
  → create tree (base_tree = head tree) → create commit (parent = head) → update ref (fast-forward only, force=false)
    (on 409/422 from the ref update, main moved: repeat the head check once, then "stale")
  → status "committed", store commit SHA + URL, write audit entry (user id only)
Netlify sees push to main → builds and deploys → UI polls deploy status (optional: link to Netlify deploy log)
```

### As built (`netlify/functions/proposal-approve.mts`, `netlify/lib/github.ts`, `netlify/lib/proposals.ts`; checked 2026-12-01)

- **Stale detection compares contents, not the compare API.** `changedSince()` reads each proposed path at the new head (`readFileAt`) and compares it with the proposal's stored `before` text (`null` = the file did not exist). The compare API was dropped because GitHub caps its file list on large comparisons, so a changed file could be missed. Cost: one Contents API call per proposed file (≤ 10), each with the 8 s timeout.
- **No return to `pending` once GitHub has answered.** After `commitFiles()` returns a result (`committed` or `stale`), the proposal moves to that status and never back to `pending`, because main may already have moved and a retry could commit twice. If that final status write fails, the error is logged and the proposal stays `approving` until recovery picks it up.
  - Exception, by design: if `commitFiles()` **throws** (a GitHub 5xx, network error or timeout), the proposal goes back to `pending` and the client gets 502 `commit_failed`, so the user can retry. The code assumes the ref update was not applied. See the risk in [ADR 0004](adr/0004-blobs-state-layout.md): a timeout *on the ref update itself* can hide a commit that did land. The content-based stale check on the retry then returns `stale` rather than committing twice, unless the proposal changes nothing.
- **Stuck-approve recovery.** An approve function that dies after `pending → approving` (60 s stop) leaves the proposal `approving`. A later Approve on a proposal that has been `approving` for more than **2 minutes** (`APPROVING_STUCK_MS`, measured from `approvingAt`):
  1. claims the recovery by rewriting `approvingAt` with compare-and-set (one recovery at a time);
  2. walks first parents from the head of main back to `baseCommitSha`, at most **50 commits**, looking for a commit message with the line `Proposal: <id>` (`findProposalCommit`);
  3. found → `committed` with that SHA (audit `recovered: true`); not found → back to `pending`, then the normal approve path runs, including the stale check;
  4. a GitHub error during recovery → 502, still `approving`, retryable after another 2 minutes.
  Within 2 minutes a second Approve gets 409 `already_handled`.
- **Proposal statuses:** `pending → approving → committed | stale`, plus `rejected` and `expired`. Only `pending` can be approved.

### Why the Git Data API, not "Create or update file contents"

The contents endpoint (`PUT /repos/{owner}/{repo}/contents/{path}`) needs `message`, base64 `content`, and the file's current `sha` when updating, and makes **one commit per file**. GitHub warns that using it in parallel with "Delete a file" *"will conflict… You must use these endpoints serially."* Files over 1 MB have limited support ([docs](https://docs.github.com/en/rest/repos/contents)).

For multi-file proposals use the Git Data API, which yields **one atomic commit** ([trees docs](https://docs.github.com/en/rest/git/trees)):

1. `GET /repos/{o}/{r}/git/ref/heads/main` → head commit SHA
2. `GET /repos/{o}/{r}/git/commits/{sha}` → base tree SHA
3. `POST /repos/{o}/{r}/git/trees` with `base_tree` and entries `{ path, mode: "100644", type: "blob", content }` (or `sha: null` to delete)
4. `POST /repos/{o}/{r}/git/commits` with `message`, `tree`, `parents: [head]`
5. `PATCH /repos/{o}/{r}/git/refs/heads/main` with `{ sha: newCommit, force: false }`

All require the fine-grained permission **Contents: write**. Single-file proposals may use the contents endpoint for simplicity.

Commit message format (`commitMessage()` in `netlify/lib/proposals.ts`):

```
agent(<name>): <title>

<summary>

Proposal: <id>
Approved via Agent Console
```

- Title and summary are written by the model, so they are untrusted. The title becomes one line of at most 120 characters. Control characters are removed from both.
- Email addresses are replaced with `[email removed]`, and git trailer lines (`Co-authored-by:`, `Signed-off-by:` and any other `…-by:` line) are removed from the summary, because commits on `main` are public.
- The commit author is the token owner. Who approved is kept only in the `audit` store, as the Supabase user id.
- The `Proposal: <id>` line is what stuck-approve recovery searches for. Don't change its format without changing `findProposalCommit()`.

---

## 4.5 Security model

### Threats and controls

| Threat | Control |
|---|---|
| Stranger uses the console / burns API credit | Supabase sign-in, verified server-side in every function, and `app_metadata.role === "super_admin"` (D7); Netlify rate limit on chat and approve; per user per UTC day 200 chats and 5,000,000 tokens, plus a site-wide daily USD budget, all in Blobs (`netlify/lib/cost.ts`, §4.2 "As built") |
| Stolen refresh token or an unattended signed-in tab approves a deploy | **Step-up on Approve:** `requireRecentAdmin` needs an interactive sign-in in the last 15 minutes, else 401 `reauth_required` (below) |
| Brute-force or credential stuffing at sign-in | Sign-in is handled by Supabase Auth (its own rate limits apply; check them in the Supabase dashboard); long random password or Google sign-in; a stolen non-admin account still gets 403 |
| API key or GitHub token leaks to the browser | Keys only in Netlify env vars with Functions scope, marked secret; never `VITE_`-prefixed; functions never echo env or raw upstream errors; CSP `connect-src` excludes `api.anthropic.com` and `api.github.com` so even injected JS cannot call them directly with a stolen key |
| Agent (or prompt injection) changes something dangerous | **Write allow-list** + **deny-list**, validated at proposal and again at approval; human approval with a visible diff |
| Agent escalates its own power | Deny writes to `netlify/**`, `netlify.toml`, `package.json`, lockfiles, `.github/**`, `.claude/**`, `scripts/**`, `knowledge/**`, `docs/security*`, `_headers`/`_redirects`, service worker files, dotfiles (full list below) |
| Agent weakens the checks that gate its own commit | Deny writes to `src/scoring/**` and to tests (`tests/**`, `*.test.*`, `*.spec.*`, `__tests__/`): the tests are the build gate for the same commit (D3), and scoring needs analyst + QA review. **Proposed** in [ADR 0005](adr/0005-console-write-scope-excludes-scoring-and-tests.md), awaiting the project lead |
| Token used against other repos | Fine-grained PAT limited to **only this repository** |
| CSRF on Approve | Bearer token in a header (not a cookie), so a cross-site request can't carry it; no function sends CORS headers, so a cross-origin `Authorization` header fails its preflight; plus `originAllowed()` on chat, approve and reject: refuse when `Sec-Fetch-Site` is present and not `same-origin`, and require an `Origin` equal to the request origin, `URL`, `DEPLOY_PRIME_URL` or `CONSOLE_ALLOWED_ORIGIN`. No per-proposal CSRF token is used: these layers replace it |
| XSS steals session | Strict CSP (no inline script, generated `connect-src`); agent output rendered as plain text with `textContent`, never `innerHTML` (lint gate); the supabase-js session lives in `sessionStorage` (this tab only, gone when the tab closes); Supabase access tokens are short-lived; Approve needs a recent sign-in |
| Replay / stale proposals | Proposals expire after 24 h; approval is single-use (Blobs `onlyIfMatch` ETag on status change); fast-forward-only ref update |
| Large/abusive payloads | Max 20 messages × 8 KB per request in, max 10 files × 100 KB per proposal |

### Sign-in: Supabase (D7, replaces the password gate)

- The browser signs in with `@supabase/supabase-js` (email + password, or "Continue with Google" with the PKCE flow and redirect back to `/console/`). `SUPABASE_URL` and `SUPABASE_ANON_KEY` are public values inlined into the console bundle at build time.
- Every console request sends `Authorization: Bearer <Supabase access token>`. Each function calls `requireAdmin` (`netlify/lib/auth.ts`):
  - Asymmetric tokens (ES256/RS256/EdDSA) are verified against the project's JWKS at `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`, with issuer `<SUPABASE_URL>/auth/v1`, audience `authenticated`, expiry, and an algorithm allow-list (no `none`, no HS256 confusion).
  - Legacy HS256 tokens are checked by asking Supabase Auth (`GET /auth/v1/user`), because we don't hold the JWT secret.
  - Access requires `app_metadata.role === "super_admin"`. `user_metadata` is ignored because users can edit it. Missing token or bad signature → 401; valid user without the role → 403.
- No service-role key and no JWT secret are used. Granting the role is a one-line SQL update on `auth.users.raw_app_meta_data` (see `/guide/`); the user then signs in again.
- CSRF: auth is a bearer header, not a cookie, so browsers don't attach it cross-site. State-changing endpoints also run `originAllowed()` (`netlify/lib/http.ts`): Fetch Metadata first (`Sec-Fetch-Site` must be `same-origin` when present), then `Origin` must be present, not `null`, and in the allowed set (request origin, `URL`, `DEPLOY_PRIME_URL`, optional `CONSOLE_ALLOWED_ORIGIN`). This replaces the per-proposal CSRF token of the original design.
- **Session storage.** The console creates the supabase-js client with `storage: window.sessionStorage`, so the session stays in one tab and is gone when the tab closes. An XSS bug in that tab could still read it. Mitigations: strict CSP (no inline script, `connect-src` limited to Open-Meteo, Supabase and self), `textContent`-only rendering, the lint rule against `innerHTML`, and the step-up below.
- **Step-up before Approve (implemented).** Approve deploys to production (D3), so `proposal-approve.mts` calls `requireRecentAdmin(req)` = `requireAdmin(req, { maxAuthAgeSec: 900 })`:
  - It takes the most recent `amr[].timestamp` among **interactive** methods only: `password`, `oauth`, `otp`, `totp`, `magiclink`, `sso/saml`. `token_refresh`, `anonymous`, `invite`, `email/signup`, `email_change` and `recovery` never count, and `iat` is never used, because a refresh resets it. So a stolen refresh token alone can't approve.
  - `amr` timestamps are Unix **seconds** ([Supabase JWT fields](https://supabase.com/docs/guides/auth/jwt-fields), via `knowledge/security-engineer/docs/supabase-auth-jwt-verification.md`).
  - Accepted when the sign-in is at most 15 minutes old, with 30 s clock tolerance. A timestamp more than 30 s in the future, or no interactive `amr` entry at all, fails closed.
  - Otherwise: **401** `{"error":"reauth_required","maxAgeSec":900}` with `WWW-Authenticate: Bearer error="insufficient_user_authentication", error_description="sign in again", max_age=900` (the RFC 9470 step-up form). The console should then ask the user to sign in again and retry Approve. The confirmation dialog remains as well.
  - Chat, proposal and reject use plain `requireAdmin` (no age limit).
- The `/console/` HTML is public (it holds no secrets). Netlify's own site password protection is still not used (D4).

### Fine-grained personal access token ([GitHub docs](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens))

- Resource owner: the user who owns the repo. *"Each token can be further limited to only access specific repositories"* → choose **Only select repositories → `Cerro`**.
- Repository permissions: **Contents: Read and write**; **Metadata: Read** (mandatory). Nothing else. Do **not** grant Workflows (so agents cannot change `.github/workflows`, which GitHub requires that permission for) or Administration.
- Expiration: default 30 days; pick **≤ 90 days** and calendar the rotation. *"Personal access tokens are like passwords."* Delete when no longer needed.
- Note: *"Tokens always include read-only access to all public repositories on GitHub."* That is harmless here.
- Defence in depth: optional GitHub **ruleset** on `main` restricting file paths (rulesets can block pushes touching given paths/extensions/sizes) so even a leaked token cannot change `netlify/functions/**`. Requires the token owner not to be in the bypass list.
- **Decided (D5):** use the fine-grained PAT. (A GitHub App with short-lived installation tokens would be stronger but was not chosen.)

### Write allow-list (as built: `netlify/lib/allowlist.ts`)

Checked when a proposal is made (`propose_change`) and again at approval. **Deny wins over allow.** Copied from the code on 2026-12-01; the code is the source of truth.

```ts
export const WRITE_ALLOW = [
  /^src\/(?!.*\.env).+\.(ts|tsx|js|jsx|css|html|json|svg)$/,
  /^public\/(?!sw\.js$).+\.(png|svg|webmanifest|json|txt)$/,
  /^docs\/(?!security).+\.md$/,
];
export const WRITE_DENY = [
  /^netlify\//, /^netlify\.toml$/, /^package(-lock)?\.json$/, /^pnpm-lock\.yaml$/,
  /^\.github\//, /^\.claude\//, /^scripts\//, /(^|\/)\.env/i, /(^|\/)\./,
  /(^|\/)_(headers|redirects)(\.|$)/i,            // Netlify routing/header files (would override the CSP)
  /(^|\/)sw\.(js|ts|mjs)$/i,                          // service worker: controls every page offline
  /^knowledge\//, /^netlify\b/i,
  // Scoring and tests (ADR 0005, proposed): change them through a pull request.
  /^src\/scoring\//i, /^tests\//i, /\.(test|spec)\.[cm]?[jt]sx?$/i, /(^|\/)__tests__\//i,
];
```

What changed from the initial design:
- `tests/**` moved from allow to deny, and `src/scoring/**`, `*.test.*`, `*.spec.*` and `__tests__/` are denied anywhere. This is the write-scope decision in [ADR 0005](adr/0005-console-write-scope-excludes-scoring-and-tests.md), **Proposed, awaiting the project lead**.
- Also denied: `_headers` and `_redirects` at any depth (a `public/_headers` would be copied into `dist/` and could override the generated CSP), service worker files `sw.js`/`sw.ts`/`sw.mjs` at any depth, `knowledge/`, and anything starting with `netlify` in any case (for example `Netlify.toml`, `netlify-x/`).
- `.env` matching is now case-insensitive (`.ENV`, `.Env.local`).

Path validation before matching (`basic()`):
- Length 1–200 characters.
- **ASCII character set only:** `^[A-Za-z0-9._@+/-]+$`. No spaces, control characters, quotes, `%`, `\` or Unicode look-alikes. NUL, backslashes and `%xx` encodings are also rejected explicitly.
- No leading `/` and no `..` segment.
- `path.posix.normalize(p)` must equal `p` (no `./`, `//` or trailing tricks).

Reads (`list_files`, `read_file`) are wider but deny `.env*`, `node_modules/`, `netlify/lib/_generated/`, `dist/`, `.git/`, key files (`.pem`, `.key`, `.p12`, `.pfx`) and `.npmrc`.

Changes to `.claude/agents/**` (editing agents themselves) should be a separate, explicitly enabled feature.

**Open question (security-engineer, for the project lead):** the console may write `src/ui/**`, `src/styles/**` and `src/copy.ts`. CLAUDE.md requires Wren (UX) and Sable (visual) review for any UI change, and `src/copy.ts` holds the required safety copy (Open-Meteo credit, NWS rip-current link, "not a safety service" note). One Approve click can't give those reviews, and under D3 the change goes straight to production. Options are listed in ADR 0005.

### No secrets in the browser (checklist)

- Build fails if `dist/` contains `sk-ant-`, `github_pat_`, or any env var value (a post-build grep in CI).
- Functions return generic errors; details go to function logs only.
- The browser never sees system prompts other than the personality excerpt.

---

## 4.6 Long agent jobs within Netlify's limits

> **Not built in v1:** the background jobs path below (`/api/jobs/*`, the `jobs` store, `JOB_RUNNER_SECRET`) does not exist. Chat is one bounded streaming call; see [ADR 0003](adr/0003-bounded-streaming-chat-no-background-jobs.md).

Limits: **60 s** for synchronous and streaming functions, **15 min** for background functions, background request payload **256 KB**, background return value discarded ([Netlify](https://docs.netlify.com/build/functions/configuration)).

| Job | Pattern |
|---|---|
| Normal chat turn (seconds) | **Streaming function** (built). Text streams to the UI; `effort: "low"`; tool loop capped at 4 rounds; one `AbortController` stops the Claude rounds and the tools' GitHub calls at 50 s, the spend of the cut-off round is estimated and recorded, and the server sends a `continue` event. No partial state is saved server-side (ADR 0003): the user sends a follow-up to continue |
| Code proposal / multi-file read (minutes) | **Background job**: `POST /api/jobs/start` (sync fn) validates input, writes `jobs/{id} = {status:"queued", input}` to Blobs, then calls the background function `POST /api/jobs/run` with just `{ jobId }` (well under 256 KB) using an internal shared secret header. The background fn runs the full tool loop (≤ ~13 min self-imposed budget), appends progress events to `jobs/{id}` and finally stores the result / `proposalId` |
| Client during a job | Poll `GET /api/jobs/{id}` every 2–3 s (or stream a short-lived SSE that re-reads Blobs for ≤ 55 s and reconnects). Show progress events ("Reading src/scoring/score.ts…") |
| Failure / timeout | Background fns are retried after 1 and 2 min on error: make the job **idempotent** (check status at start; skip if `done`), and record `attempt` |

Also: use `context.waitUntil()` for post-response work like writing audit logs.

Claude-side settings for long jobs: stream the request (`client.messages.stream` + `finalMessage()`), `max_tokens` ~32–64k, `effort: "high"`, optionally a **task budget** (`output_config.task_budget`, beta `task-budgets-2026-03-13`, min 20,000 tokens) so the agent paces itself.

---

## 4.7 Cost controls

- Per-agent default model and effort; Haiku 5.5 for "explain" agents, Opus 5.5 for code proposals.
- Built (`netlify/lib/cost.ts`): price each round from `usage` (input, output, cache writes at 1.25×, cache reads at 0.1×), summing `usage.iterations` per model when a server-side fallback ran; estimate rounds that were aborted mid-stream; add the result to a site-wide daily USD counter and a per-user daily token counter in Blobs; refuse new turns when `AGENT_DAILY_BUDGET_USD` is spent or the user has used 5,000,000 tokens today (UTC days). Details in §4.2 "As built".
- Prompt caching on system prompts; trim chat history beyond N turns (summarise).

## Sources

- Claude Code subagents — https://code.claude.com/docs/en/sub-agents
- Claude Messages API reference — https://platform.claude.com/docs/en/api/messages
- Claude tool use overview — https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview
- Anthropic TypeScript SDK streaming / tool use patterns (Claude API reference skill, models table cached 2026-11-03)
- GitHub REST: repository contents — https://docs.github.com/en/rest/repos/contents
- GitHub REST: Git trees (multi-file commits) — https://docs.github.com/en/rest/git/trees
- GitHub: managing personal access tokens — https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens
- GitHub: about rulesets — https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets
- Netlify configuration limits, background functions, Blobs, env vars, rate limiting — see [03-architecture.md](03-architecture.md#sources)
