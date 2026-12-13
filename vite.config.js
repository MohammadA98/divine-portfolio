import { defineConfig } from 'vite';
// base './' so the build works from any subpath (GitHub Pages, a folder, an artifact)
export default defineConfig({ base: './', build: { target: 'es2020', chunkSizeWarningLimit: 900 } });
