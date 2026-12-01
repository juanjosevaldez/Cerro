// Copy deck (Wren, ux-designer-apple-hig). Sentence case, calm, honest; never "safe to swim".
// Base: knowledge/ux-designer-apple-hig/examples/copy-deck.json.
// Rules: say what happened and what to do next; no blame; no "oops"; verbs on buttons; units on numbers.
export const COPY = {
  "verdict.great": "Great beach day",
  "verdict.good": "Good beach day",
  "verdict.fair": "Fair",
  "verdict.poor": "Poor",
  "verdict.no-go": "Not a beach day",
  bestWindow: "Best {start}–{end}",
  noWindow: "No good 3-hour window in daylight",
  "confidence.high": "Forecast confidence: high",
  "confidence.medium": "Forecast confidence: medium (3–4 days out)",
  "confidence.low": "Forecast confidence: low (5+ days out, or no wave data)",
  "state.loading": "Getting the latest forecast…",
  "state.updated": "Updated {ago}.",
  "state.offline": "You're offline. Showing the forecast from {time}.",
  // Online, but the forecast service didn't answer and we are showing saved data. Don't say "offline" here.
  "state.stale": "Can't reach the forecast right now. Showing the forecast from {time}.",
  "state.error": "Can't reach the forecast right now. Try again in a minute.",
  "button.retry": "Try again",
  "button.install": "Install app",
  "button.dismiss": "Not now",
  "install.heading": "Get Beach Day on your home screen",
  "install.ios": "To install, tap Share, then Add to Home Screen.",
  "install.prompt": "Install Beach Day to open it from your home screen, even offline.",
  "update.available": "A new version of Beach Day is ready.",
  "update.reload": "Reload",
  "footer.attribution": "Weather data by Open-Meteo.com",
  "footer.disclaimer": "Not a safety service. Check lifeguard flags and the National Weather Service before swimming.",
  "footer.ripLink": "Rip current forecast (NWS)",

  // Agent Console: sign-in
  "console.signin.title": "Sign in to the Agent Console",
  "console.signin.why": "Only project admins can use the console.",
  "console.signin.submit": "Sign in",
  "console.signin.google": "Continue with Google",
  "console.signin.working": "Signing in…",
  "console.signin.missing": "Enter your email and password.",
  "console.signin.failed": "That email and password didn't match. Check them and try again.",
  "console.signin.googleFailed": "Google sign-in didn't start. Try again, or sign in with your email and password.",
  "console.signin.expired": "Your sign-in has expired. Sign in again.",
  "console.notAdmin": "You're signed in, but this account can't use the console. Ask the project lead to give it the super_admin role, then sign in again.",
  "console.notConfigured": "Sign-in isn't set up yet. Add SUPABASE_URL and SUPABASE_ANON_KEY in Netlify, then redeploy.",
  "console.signout": "Sign out",
  "console.signedOut": "Signed out.",

  // Agent Console: agent list
  "console.agents.loading": "Loading agents…",
  "console.agents.count": "{n} agents.",
  "console.agents.empty": "No agents found. Check that the agent files are in .claude/agents and redeploy.",
  "console.agents.error": "The agent list couldn't load. Try again in a minute.",

  // Agent Console: chat
  "console.chat.placeholder": "Ask {agent} something…",
  "console.chat.send": "Send",
  "console.chat.thinking": "{agent} is answering…",
  "console.chat.done": "{agent} finished answering.",
  "console.chat.error": "The agent couldn't answer. Try again in a moment.",

  // Agent Console: proposals, Approve (D3: commits straight to main and redeploys the live app) and Reject
  "console.proposal.review": "Review changes",
  "console.proposal.files": "{n} files changed",
  "console.proposal.file": "1 file changed",
  "console.proposal.loadFailed": "That proposal couldn't load. Try again.",
  "console.approve.button": "Approve…",
  "console.reject.button": "Reject",
  "console.approve.title": "Commit “{title}” to main?",
  "console.approve.body": "This deploys to the live app for everyone. You can roll back from Netlify if needed.",
  "console.approve.confirm": "Commit and deploy",
  "console.approve.cancel": "Cancel",
  "console.approve.working": "Committing…",
  "console.approve.done": "Committed {sha}. Netlify is deploying.",
  "console.approve.stale": "This proposal is out of date: {files} changed since it was written. Ask the agent to update it.",
  "console.approve.failed": "The commit didn't go through, so main is unchanged. Try again, or ask the agent to propose it again.",
  // Network dropped before we heard back: the commit may or may not have happened. Don't claim either.
  "console.approve.unknown": "We lost the connection before we heard back. Check the commit history on GitHub before you try again.",
  "console.rejected": "Proposal rejected. Nothing was committed.",
  "console.reject.failed": "The proposal wasn't rejected. Try again.",
} as const;

export type CopyKey = keyof typeof COPY;
export function t(key: CopyKey, vars: Record<string, string | number> = {}): string {
  return COPY[key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
