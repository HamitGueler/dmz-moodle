import { Platform } from 'react-native';
import { UserFacingError } from './api';

/**
 * PDF seitenweise darstellen (README, Abschnitt 5 „Material“). Im Web mit pdf.js aus public/pdfjs
 * (scripts/copy-pdfjs.mjs), zur Laufzeit als Modul geladen; jede Seite wird als Bild gerendert. In der
 * App öffnet die Datei im System-Browser bzw. -Betrachter, der selbst blättern kann.
 */
export const pdfPagesSupported = Platform.OS === 'web' && typeof document !== 'undefined';

export type PdfPage = { uri: string; width: number; height: number };
export type PdfDocument = { pageCount: number; render: (page: number, width: number) => Promise<PdfPage>; close: () => void };

type PdfJs = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (src: { data: Uint8Array }) => { promise: Promise<PdfJsDocument> };
};
type PdfJsDocument = {
  numPages: number;
  getPage: (n: number) => Promise<{
    getViewport: (o: { scale: number }) => { width: number; height: number };
    render: (o: { canvasContext: CanvasRenderingContext2D; canvas: HTMLCanvasElement; viewport: unknown }) => { promise: Promise<void> };
  }>;
  destroy: () => Promise<void>;
};

/** Basisadresse der ausgelieferten Dateien (auch in Unterordnern, z. B. in der Artifact-Vorschau). */
function assetBase(): string {
  const script = Array.from(document.querySelectorAll('script[src]')).map((s) => (s as HTMLScriptElement).src).find((s) => /\/_?expo\/static\//.test(s));
  if (script) return script.slice(0, script.search(/\/_?expo\/static\//) + 1);
  return `${window.location.origin}/`;
}

let loading: Promise<PdfJs> | null = null;

function loadPdfJs(): Promise<PdfJs> {
  const w = window as unknown as { __dmzPdfjs?: PdfJs };
  if (w.__dmzPdfjs) return Promise.resolve(w.__dmzPdfjs);
  loading ??= new Promise<PdfJs>((resolve, reject) => {
    const base = assetBase();
    const timer = setTimeout(() => reject(new UserFacingError('Der PDF-Betrachter konnte nicht geladen werden.')), 15000);
    window.addEventListener(
      'dmz-pdfjs',
      () => {
        clearTimeout(timer);
        const lib = w.__dmzPdfjs!;
        lib.GlobalWorkerOptions.workerSrc = `${base}pdfjs/pdf.worker.min.js`;
        resolve(lib);
      },
      { once: true },
    );
    const script = document.createElement('script');
    script.type = 'module';
    script.src = `${base}pdfjs/loader.js`;
    script.onerror = () => {
      clearTimeout(timer);
      loading = null;
      reject(new UserFacingError('Der PDF-Betrachter konnte nicht geladen werden.'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/** Datei als Bytes holen (signierte Adresse, Blob- oder Data-Adresse der Vorschau). */
export async function fetchBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new UserFacingError(res.status === 404 ? 'Die Datei ist nicht mehr verfügbar.' : 'Die Datei konnte nicht geladen werden.');
  return new Uint8Array(await res.arrayBuffer());
}

export async function openPdf(url: string): Promise<PdfDocument> {
  const [lib, data] = await Promise.all([loadPdfJs(), fetchBytes(url)]);
  let doc: PdfJsDocument;
  try {
    doc = await lib.getDocument({ data }).promise;
  } catch {
    throw new UserFacingError('Die PDF-Datei ist beschädigt oder geschützt.');
  }
  return {
    pageCount: doc.numPages,
    render: async (n, width) => {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: (width / base.width) * ratio });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new UserFacingError('Die Seite konnte nicht dargestellt werden.');
      await page.render({ canvasContext: ctx, canvas, viewport }).promise;
      return { uri: canvas.toDataURL('image/png'), width: viewport.width / ratio, height: viewport.height / ratio };
    },
    close: () => void doc.destroy().catch(() => undefined),
  };
}

/** Datei herunterladen: im Web über einen Download-Link mit Dateinamen. */
export async function downloadFile(url: string, fileName: string): Promise<void> {
  const bytes = await fetchBytes(url);
  const blobUrl = URL.createObjectURL(new Blob([bytes as BlobPart]));
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000);
}
