import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Two builds:
// · `npm run build`: one self-contained dist/index.html (fonts, code, models inlined), so the
//   game opens straight from disk in class with no server and no Wi-Fi.
// · `npm run build:pages`: for GitHub Pages: separate files with hashed names (dist-pages/), so
//   the browser downloads them in parallel, keeps them in its cache, and a second visit is instant.
export default defineConfig(({ mode }) => {
  const pages = mode === 'pages';
  return {
    base: './',
    assetsInclude: ['**/*.glb', '**/*.hdr'],
    plugins: pages ? [] : [viteSingleFile({ removeViteModuleLoader: true })],
    build: pages
      ? { outDir: 'dist-pages', assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 }
      : { assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 4000 },
  };
});
