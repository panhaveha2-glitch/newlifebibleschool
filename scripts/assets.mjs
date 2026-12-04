import { copyFile, cp, mkdir } from 'node:fs/promises';
await mkdir('public/pdfjs', {recursive: true});
await copyFile('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'public/pdfjs/worker.mjs');
for (const directory of ['cmaps', 'standard_fonts', 'wasm']) {
  await cp('node_modules/pdfjs-dist/' + directory, 'public/pdfjs/' + directory, {recursive: true});
}
