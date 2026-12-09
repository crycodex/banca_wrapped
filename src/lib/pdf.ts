import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PdfPage } from './types';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export class PdfPasswordError extends Error {
  constructor(public incorrect: boolean) {
    super(incorrect ? 'Contraseña incorrecta' : 'El PDF tiene contraseña');
  }
}

/** Reads every page's text with coordinates. Runs 100% in the browser. */
export async function readPdf(data: ArrayBuffer, password?: string): Promise<PdfPage[]> {
  const task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)), password, verbosity: 0 });
  let doc: pdfjs.PDFDocumentProxy;
  try {
    doc = await task.promise;
  } catch (err: any) {
    void task.destroy();
    if (err?.name === 'PasswordException') throw new PdfPasswordError(err.code === 2);
    throw err;
  }
  const pages: PdfPage[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    pages.push(
      tc.items
        .filter((i): i is (typeof i & { str: string; transform: number[] }) => 'str' in i)
        .map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5] })),
    );
  }
  await task.destroy();
  return pages;
}
