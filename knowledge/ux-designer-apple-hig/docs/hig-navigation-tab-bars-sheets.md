# Apple HIG: tab bars and sheets

Sources (read 2026-12-01):
- Tab bars: https://developer.apple.com/design/human-interface-guidelines/tab-bars
- Sheets: https://developer.apple.com/design/human-interface-guidelines/sheets

## Tab bars (quoted headings)
- "**Use a tab bar to support navigation, not to provide actions.**"
- "**Use the appropriate number of tabs required to help people navigate your app.**"
- "**Include tab labels to help with navigation.**"
- "**Make sure the tab bar is visible when people navigate to different sections of your app.**"
- "**Don't disable or hide tab bar buttons, even when their content is unavailable.**" (Show an explanatory empty state inside the tab instead.)
- "**Use a badge to indicate that critical information is available.**"
- "A tab bar floats above content at the bottom of the screen. Its items rest on a Liquid Glass background that allows content beneath to peek through."

## Sheets
- "A sheet helps people perform a scoped task that's closely related to their current context."
- Detents: *large* (fully expanded) and *medium* (about half height); custom detents allowed.
- "The **Cancel** (or Close) button dismisses a sheet without saving any changes." "The **Done** button dismisses a sheet after completing a task…"
- "**Provide an alternative to the Done button.** If you provide a Done button, always pair it with a Cancel button…"
- "If people have unsaved changes in the sheet when they begin swiping to dismiss it, use an action sheet to let them confirm their action."
- "**Display only one sheet at a time from the main interface.**"
- For important information or choices, "consider using an alert or action sheet".

## Beach Day application
- Tabs: Today, Week, Compare, Settings (navigation only; "Refresh" is not a tab). The Agent Console lives under Settings.
- Beach picker: a medium-detent sheet with Cancel; selecting a beach closes it.
- Approve in the console: a confirmation sheet with "Commit and deploy" and "Cancel", because it changes the live app (decision D3).
