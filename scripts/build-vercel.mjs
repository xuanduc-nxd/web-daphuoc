import { build } from 'esbuild';

// Keep the bundle two levels below the repository root, like src/core/config.ts.
// Bundle the HTML parser with its CommonJS caller so the runtime never requires ESM.
await build({
  entryPoints: ['src/app.ts'],
  outfile: 'dist/server/app.mjs',
  platform: 'node',
  target: 'node24',
  format: 'esm',
  bundle: true,
  banner: { js: "import { createRequire as nodeRequire } from 'node:module'; const require = nodeRequire(import.meta.url);" },
});
