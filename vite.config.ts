import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** `app` is the downloadable game (Windows + Android), `qa` the same with the engine opened up for the test scripts. */
const OUT: Record<string, string> = { app: 'dist-app', qa: 'dist-qa' };

export default defineConfig(({ mode }) => ({
  // GitHub Pages serves the game from /stack-drift/; everything else stays at /.
  base: process.env.PAGES_BASE ?? '/',
  build: { outDir: OUT[mode] ?? 'dist', chunkSizeWarningLimit: 2000 },
  plugins: [react()],
  server: {
    port: 5178,
  },
}));
