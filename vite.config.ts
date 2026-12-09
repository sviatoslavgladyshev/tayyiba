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
    // Dev only: bundle every library up front. Otherwise Vite discovers three's add-ons late (the
    // 3D scene is imported lazily), re-bundles, and RELOADS the page: the opening played twice.
    optimizeDeps: {
      include: [
        'gsap', 'three',
        'three/addons/environments/RoomEnvironment.js',
        'three/examples/jsm/environments/RoomEnvironment.js',
        'three/addons/geometries/RoundedBoxGeometry.js',
        'three/addons/libs/meshopt_decoder.module.js',
        'three/addons/loaders/GLTFLoader.js',
        'three/addons/postprocessing/EffectComposer.js',
        'three/addons/postprocessing/OutputPass.js',
        'three/addons/postprocessing/RenderPass.js',
        'three/addons/postprocessing/UnrealBloomPass.js',
        'three/addons/utils/SkeletonUtils.js',
      ],
    },
    server: {
      watch: {
        // iCloud Desktop sends metadata events even when source files haven't changed.
        usePolling: process.platform === 'darwin',
        interval: 500,
        ignored: ['**/dist-pages/**', '**/node_modules 2/**'],
      },
      warmup: { clientFiles: ['./src/main.ts', './src/scene/hero.ts'] },
    },
    plugins: pages ? [] : [viteSingleFile({ removeViteModuleLoader: true })],
    build: pages
      ? { outDir: 'dist-pages', assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 }
      : { assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 4000 },
  };
});
