// Loads the Playwright that is pre-installed in this environment (resolvable with require, not ESM import).
// In the real Beach Day repo, add @playwright/test as a devDependency and import it normally instead.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
export const { chromium, devices } = require("playwright");
