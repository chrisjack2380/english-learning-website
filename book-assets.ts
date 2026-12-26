import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

// Explicit allowlist. Neither the reader nor its workers use a public CDN.
// Ship the CPU variants selected at runtime by Tesseract.js 7 (full core for Chinese configuration).
export function bookAssets(): Plugin {
  const files = new Map<string, string>();
  function asset(folder: string, source: string, name = source.split('/').at(-1)!) {
    files.set('reader/' + folder + '/' + name, join('node_modules', source));
  }
  for (const folder of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
    const dir = 'pdfjs-dist/' + folder;
    for (const name of readdirSync(join('node_modules', dir))) {
      if (!name.startsWith('quickjs-')) asset('pdf/' + folder, dir + '/' + name);
    }
  }
  asset('pdf', 'pdfjs-dist/LICENSE', 'LICENSE.txt');
  asset('pdf', 'pdfjs-dist/build/pdf.worker.min.mjs', 'pdf.worker.min.js');
  asset('pdf', 'pdfjs-dist/build/pdf.renderer.min.mjs', 'pdf.renderer.min.js');
  for (const path of ['worker.min.js', 'worker.min.js.LICENSE.txt', 'tesseract.min.js.LICENSE.txt'])
    asset('ocr', 'tesseract.js/dist/' + path);
  asset('ocr', 'tesseract.js/LICENSE.md');
  asset('ocr', 'tesseract.js-core/LICENSE', 'LICENSE-core.txt');
  for (const variant of ['', '-simd', '-relaxedsimd'])
    for (const core of ['', '-lstm'])
      asset('ocr', 'tesseract.js-core/tesseract-core' + variant + core + '.wasm.js');
  for (const lang of ['eng', 'chi_sim'])
    asset('ocr', '@tesseract.js-data/' + lang + '/4.0.0_best_int/' + lang + '.traineddata.gz');
  return {
    name: 'same-origin-reader-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const prefix = server.config.base;
        const path = req.url?.split('?')[0] || '';
        if (!path.startsWith(prefix)) return next();
        const source = files.get(path.slice(prefix.length));
        if (!source) return next();
        res.setHeader(
          'Content-Type',
          path.endsWith('.js')
            ? 'text/javascript'
            : path.endsWith('.wasm')
              ? 'application/wasm'
              : 'application/octet-stream',
        );
        res.end(readFileSync(source));
      });
    },
    generateBundle() {
      for (const [fileName, file] of files)
        this.emitFile({ type: 'asset', fileName, source: readFileSync(file) });
    },
  };
}
