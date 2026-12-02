import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["tests/unit/**/*.test.ts", "tests/functions/**/*.test.ts"], environment: "node", setupFiles: ["tests/setup/hermetic-env.ts"] },
  define: { __SUPABASE_URL__: '""', __SUPABASE_ANON_KEY__: '""' },
});
