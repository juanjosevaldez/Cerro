# Background features, Web Push and when to go native

Sources (read 2026-12-01):
- MDN, Offline and background operation: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation
- WebKit, Web Push for Web Apps on iOS and iPadOS: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- Capacitor docs: https://capacitorjs.com/docs

## Background (MDN)
- Background Sync fires `sync` when connectivity returns; "if the promise rejects, then the browser may retry".
- Periodic Background Sync: "it's up to the browser how often to generate periodic sync events. Apps that users open and interact with often will be more likely to receive periodic sync events". Needs permission; Chromium only in practice.
- Push: "all browsers require push events to be user visible, meaning that they generate a user-visible notification." Silent push is not supported.

## iOS (WebKit)
- "Now with iOS and iPadOS 16.4, we are adding support for Web Push to Home Screen web apps."
- Permission request must be "in response to direct user interaction — such as tapping on a 'subscribe' button".
- Home Screen web apps support the Badging API.

## Capacitor
"A cross-platform native runtime that makes it easy to build performant mobile applications that run natively on iOS, Android, and more using modern web tooling", with a plugin API (Swift, Java, JavaScript) for native features. Consider it only for App Store presence, widgets, or reliable background alerts.
