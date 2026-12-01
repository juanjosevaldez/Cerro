# Playwright: emulating phones, time zones and offline

Source: https://playwright.dev/docs/emulation (read 2026-12-01)

```js
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'Mobile Safari', use: {
        ...devices['iPhone 13'],
        permissions: ['notifications', 'geolocation'],
        geolocation: { longitude: 12.492507, latitude: 41.889938 },
        colorScheme: 'dark',
        reducedMotion: 'reduce',
        offline: true,
    } },
  ],
  use: { locale: 'en-GB', timezoneId: 'Europe/Paris' },
});
```
Library form:
```js
const context = await browser.newContext({ ...devices['iPhone 13'], locale: 'de-DE', timezoneId: 'Europe/Berlin',
  permissions: ['geolocation'], geolocation: { longitude: 41.890221, latitude: 12.492348 },
  colorScheme: 'dark', reducedMotion: 'reduce', offline: true });
```
Options shown: device descriptors from `devices`, `viewport`, `isMobile`, `permissions`, `geolocation`, `colorScheme`, `reducedMotion`, `offline`, `locale`, `timezoneId`. (`context.setOffline(true)` switches offline mid-test.)

## Beach Day projects
- `iPhone 15` / `iPhone 13` and `Pixel 7` projects, `timezoneId: 'America/New_York'`, `locale: 'en-US'`.
- Also run one project with a **different** `timezoneId` (e.g. `Europe/Madrid`) to prove "today" is still the Florida day.
- `reducedMotion: 'reduce'` and `colorScheme: 'dark'` projects for the design checks.
- Note: device descriptors for iPhone default to WebKit; if only Chromium is installed, the descriptor still sets the iPhone UA, viewport and touch.
