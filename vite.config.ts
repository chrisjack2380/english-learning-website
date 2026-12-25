import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { bookAssets } from './book-assets.ts';
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [
    react(),
    bookAssets(),
    {
      name: 'production-content-security-policy',
      apply: 'build',
      transformIndexHtml() {
        return [
          {
            tag: 'meta',
            attrs: {
              'http-equiv': 'Content-Security-Policy',
              content:
                "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; media-src 'self' blob:; connect-src 'self' https:; object-src 'none'; base-uri 'self'; form-action 'self'",
            },
            injectTo: 'head-prepend',
          },
        ];
      },
    },
  ],
  server: { port: 5173, strictPort: true },
});
