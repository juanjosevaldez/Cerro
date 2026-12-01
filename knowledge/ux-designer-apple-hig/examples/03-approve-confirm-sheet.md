# Example 3: Agent Console — reviewing and approving a proposal

Decision D3: Approve commits straight to `main` and redeploys production, so the flow must make the consequence unmistakable and easy to cancel.

## Flow
1. Chat shows a **proposal card**: title, agent name, one-line summary, "3 files changed", **Review changes**.
2. **Review changes** opens a large-detent sheet with:
   - the unified diff (`+`/`−` markers and line numbers, not colour alone),
   - **Approve…** and **Reject** buttons, plus Close.
3. **Approve…** opens a confirmation alert (HIG: use an alert for consequential choices; one sheet at a time):
   - Title: Commit “Tune UV advice” to main?
   - Body: This deploys to the live app for everyone. You can roll back from Netlify if needed.
   - Buttons: **Commit and deploy** (default) · **Cancel**
4. While committing: button disabled, status "Committing…" announced politely; double taps do nothing (single-use approve on the server).
5. Done: "Committed 3f2a1c9. Netlify is deploying." with links to the commit and the deploy log.
6. Failure: "This proposal is out of date: src/scoring/uv.ts changed since it was written. Ask the agent to update it." + **Ask agent to update**.

## Why
- The verb names the result ("Commit and deploy"), not "OK" (HIG Writing: action oriented).
- Cancel is always present (HIG Sheets: pair Done with Cancel).
- Session older than 15 minutes → ask the user to sign in again with Supabase (email and password, or Continue with Google) before committing (security requirement, D7), with the reason stated. Keep the proposal on screen while they do. If the signed-in user is not a `super_admin`, show "This account can't approve changes" and no Approve button.
