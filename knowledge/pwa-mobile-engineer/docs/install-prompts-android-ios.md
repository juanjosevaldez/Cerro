# Install prompts on Android and iOS

Sources (read 2026-12-01):
- web.dev, Installation prompt: https://web.dev/learn/pwa/installation-prompt
- MDN, Making PWAs installable (Android/iOS notes): https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
- WebKit, Web Push for Web Apps on iOS and iPadOS: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/

## Android / Chromium: `beforeinstallprompt`
web.dev code:
```js
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();          // prevents the default mini-infobar or install dialog on mobile
  deferredPrompt = e;          // save it to trigger later
  showInAppInstallPromotion();
});
```
- Call `deferredPrompt.prompt()` from your own button; `deferredPrompt.userChoice` resolves with what the user did.
- MDN: the event fires "as soon as the browser has determined that the PWA is installable."
- Chrome on devices with Google Mobile Services installs a **WebAPK** (launcher entry, app switcher, system settings).
- Where to prompt: "when your users are most engaged"; for us, after the first successful forecast view or from Settings.

## iOS / iPadOS
- "iOS/iPadOS has no install prompt (`beforeinstallprompt` is not supported)… you can display manual installation instructions to the user."
- iOS 16.4+: Safari, Chrome, Edge, Firefox and Orion can all add to Home Screen from the **Share** menu (MDN; WebKit: "third-party browsers can now offer their users the ability to add websites and web apps to the Home Screen from the Share menu").
- A manifest with `display: standalone` or `fullscreen` makes the site a "Home Screen web app" (WebKit).
- `apple-touch-icon` "will take precedence over the Manifest-declared icons" (WebKit).

## Hide install UI once installed (web.dev)
```css
#installInstructions { display: none }
@media (display-mode: browser) { #installInstructions { display: block } }
```
On iOS also check `navigator.standalone`.
