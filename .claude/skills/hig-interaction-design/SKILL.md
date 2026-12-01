---
name: hig-interaction-design
description: "Interaction and information design for Beach Day following Apple's Human Interface Guidelines: navigation, flows, hierarchy, states, gestures and the install hint. Use when designing or reviewing flows, navigation or screen structure."
user-invocable: false
---

# Interaction design (HIG-inspired)

## Core flow
Open app → last beach's Today verdict in ≤ 1 tap → week → day detail.
- First run: pick a beach, or use location after a tap.
- The answer comes first ("Great beach day, best 10 am–1 pm"), then reasons, then detail.

## Navigation
- Bottom tab bar: Today, Week, Compare, Settings. Sheets for the beach picker and details.
- The console is not in the tab bar; reach it from Settings → "Agent Console".

## States
Design loading (skeletons), offline ("Showing forecast from 9:40 am"), error (plain cause and retry), empty and stale states for every screen.

## Gestures
Every gesture (swipe between days, pull to refresh) has a visible button alternative.

## Install hint
- iOS, not standalone: a one-time card with "Share → Add to Home Screen" steps.
- Android: an Install button when `beforeinstallprompt` fired.
- Both are easy to dismiss and never block content.

## Console flows
- Login; agent list (name, model, personality); chat.
- Proposal card: summary, files, diff.
- Approve: a confirm sheet saying "This will commit to main and redeploy the live app".
- Then show the committed SHA and deploy status.

## Principles
Clarity, deference to content, consistent placement, forgiving input, and honest uncertainty (the confidence label).
