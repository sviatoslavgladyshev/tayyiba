import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained dist/index.html (fonts, code and content inlined) so the
// game opens straight from disk with no server and no Wi-Fi.
// Your own photos and recordings stay as files in dist/images and dist/audio.
export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb', '**/*.hdr'],
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  build: { assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 4000 },
});
