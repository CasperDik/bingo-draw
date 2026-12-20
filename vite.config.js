import { defineConfig } from 'vite';
// APP_BUILD is set by CI (commit count), so the website and the Android versionCode share one number
const build = process.env.APP_BUILD;
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(build ? `1.0.${build}` : 'dev') },
});
