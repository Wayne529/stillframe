import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['libraw-wasm'] },
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022' },
});
