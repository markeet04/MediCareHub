import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

const API = process.env.VITE_API_PROXY ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  css: {
    // Bootstrap 5.3's own Sass triggers Dart Sass deprecation notices; they are not ours to fix.
    preprocessorOptions: { scss: { quietDeps: true, silenceDeprecations: ['mixed-decls'] } },
  },
  server: {
    port: 5173,
    // Lets a phone reach the dev server through a tunnel (WhatsApp webhook + links in messages).
    allowedHosts: ['.trycloudflare.com', '.ngrok-free.app'],
    // Same-origin in development: the httpOnly refresh cookie and websockets just work.
    proxy: {
      '/api': { target: API, changeOrigin: true },
      '/socket.io': { target: API, ws: true, changeOrigin: true },
    },
  },
  build: {
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router'],
          data: ['@tanstack/react-query', 'socket.io-client', 'zod', 'react-hook-form'],
        },
      },
    },
  },
});
