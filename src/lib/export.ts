import { domToPng } from 'modern-screenshot';

export const EXPORT_W = 1080;
export const EXPORT_H = 1920;

/** Renders a story node to a 1080×1920 PNG data URL. */
export async function storyToPng(el: HTMLElement): Promise<string> {
  await document.fonts.ready;
  const rect = el.getBoundingClientRect();
  return domToPng(el, {
    scale: EXPORT_W / rect.width,
    width: rect.width,
    height: rect.height,
    backgroundColor: getComputedStyle(el).backgroundColor,
    // Drop the transient GSAP transform/opacity so the capture is clean.
    style: { transform: 'none', opacity: '1', visibility: 'visible' },
  });
}

export function download(dataUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
}

export function storyFilename(index: number, id: string) {
  return `wrapped-mi-bolsillo-${String(index + 1).padStart(2, '0')}-${id}.png`;
}
