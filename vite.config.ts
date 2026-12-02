import { defineConfig } from "vite";
import { resolve } from "node:path";

// Supabase URL and anon key are PUBLIC values (D7). They are read from SUPABASE_URL / SUPABASE_ANON_KEY at
// build time and inlined only into the console bundle. Never add a secret here.
// .trim(): a value pasted into Netlify with a stray space or line break must not break sign-in.
const supabaseUrl = (process.env.SUPABASE_URL ?? "").trim();
const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY ?? "").trim();

export default defineConfig({
  envPrefix: "BEACHDAY_PUBLIC_", // nothing uses it; stops accidental VITE_* exposure of other vars
  define: {
    __SUPABASE_URL__: JSON.stringify(supabaseUrl),
    __SUPABASE_ANON_KEY__: JSON.stringify(supabaseAnonKey),
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    // Lightning CSS (Vite 8 default) merges `backdrop-filter` and `-webkit-backdrop-filter` and keeps only the
    // prefixed one, so reduced-transparency rules stop working in Chromium. esbuild keeps both.
    cssMinify: "esbuild",
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        howItWorks: resolve(import.meta.dirname, "how-it-works/index.html"),
        resources: resolve(import.meta.dirname, "resources/index.html"),
        guide: resolve(import.meta.dirname, "guide/index.html"),
        console: resolve(import.meta.dirname, "console/index.html"),
        offline: resolve(import.meta.dirname, "offline.html"),
      },
    },
  },
});
