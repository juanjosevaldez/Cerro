// Static pages (How it works, Resources, Guide, Offline): register the service worker and keep focused nav links in view.
import { registerServiceWorker, setupNavFocus } from "../pwa.ts";
registerServiceWorker();
setupNavFocus();
