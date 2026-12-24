import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath, URL } from 'node:url';

// VITE_BASE lets the GitHub Pages build serve from /<repo>/ instead of the domain root.
// VITE_EDITION=standalone builds one self-contained index.html (dist-standalone/) to share.
const standalone = process.env.VITE_EDITION === 'standalone';

export default defineConfig({
  base: standalone ? './' : process.env.VITE_BASE || '/',
  plugins: standalone ? [react(), viteSingleFile()] : [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: standalone
    ? { outDir: 'dist-standalone', chunkSizeWarningLimit: 6000 }
    : {
        chunkSizeWarningLimit: 1600,
        rollupOptions: {
          output: {
            manualChunks: {
              three: ['three', '@react-three/fiber', '@react-three/drei'],
              charts: ['recharts'],
            },
          },
        },
      },
});
