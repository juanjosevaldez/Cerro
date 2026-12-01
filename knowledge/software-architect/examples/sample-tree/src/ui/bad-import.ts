// BAD: browser code must never import server code.
import { readSecret } from "../../netlify/lib/secrets.ts";
export const x = readSecret;
