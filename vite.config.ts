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
      transformIndexHtml(_html, context) {
        // Publish the exact lazy entry filenames for this build. Retrying a
        // failed import must not mix a new deployment with the current page.
        const entries = Object.values(context.bundle ?? {}).flatMap((chunk) =>
          chunk.type === 'chunk' &&
          chunk.isDynamicEntry &&
          /^(Books|Knowledge|Explore|DictionaryEntry|CommunicationPlayer|OfficeWorld)$/.test(
            chunk.name,
          )
            ? [{ tag: 'meta', attrs: { name: 'chunk-' + chunk.name, content: chunk.fileName } }]
            : [],
        );
        return [
          ...entries,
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
