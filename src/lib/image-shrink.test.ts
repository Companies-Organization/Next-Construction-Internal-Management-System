import { afterEach, describe, expect, it, vi } from 'vitest';
import { shrinkImage, shrinkSize } from './image-shrink';

const MB = 1024 * 1024;
const file = (type: string, size: number, name = 'site.png') =>
  new File([new Uint8Array(size)], name, { type });

/** Stands in for the browser's decoder and canvas. */
function fakeBrowser(width: number, height: number, outBytes: number) {
  const drawn: number[][] = [];
  const close = vi.fn();
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width, height, close })),
  );
  vi.stubGlobal('document', {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        fillRect: () => undefined,
        drawImage: (...args: unknown[]) => drawn.push(args.slice(1) as number[]),
      }),
      toBlob: (done: (b: Blob) => void, type: string) =>
        done(new Blob([new Uint8Array(outBytes)], { type })),
    }),
  });
  return { drawn, close };
}

afterEach(() => vi.unstubAllGlobals());

describe('shrinkSize', () => {
  it('fits the longer side into 2000 px and keeps the shape', () => {
    expect(shrinkSize(4000, 3000)).toEqual({ width: 2000, height: 1500 });
    expect(shrinkSize(3000, 4000)).toEqual({ width: 1500, height: 2000 });
  });

  it('never makes a picture bigger', () => {
    expect(shrinkSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe('shrinkImage', () => {
  it('turns a large photo into a smaller JPEG', async () => {
    const { drawn, close } = fakeBrowser(4000, 3000, 500);
    const out = await shrinkImage(file('image/png', 7 * MB), 'MACHINE_PHOTO');
    expect(out.type).toBe('image/jpeg');
    expect(out.name).toBe('site.jpg');
    expect(out.size).toBe(500);
    expect(drawn[0]).toEqual([0, 0, 2000, 1500]);
    expect(close).toHaveBeenCalled();
  });

  it('leaves small photos, PDFs and the letterhead logo as they are', async () => {
    fakeBrowser(4000, 3000, 10);
    for (const [f, purpose] of [
      [file('image/jpeg', MB / 2), 'SITE_PHOTO'],
      [file('application/pdf', 4 * MB), 'SUPPLIER_BILL'],
      [file('image/png', 2 * MB), 'LETTERHEAD_LOGO'],
    ] as const)
      expect(await shrinkImage(f, purpose)).toBe(f);
  });

  it('keeps the original when the result is no smaller', async () => {
    fakeBrowser(1000, 800, 3 * MB);
    const f = file('image/jpeg', 2 * MB);
    expect(await shrinkImage(f, 'SITE_PHOTO')).toBe(f);
  });

  it('keeps the original when the file cannot be read as a picture, so the server can refuse it', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => Promise.reject(new Error('bad image'))),
    );
    const f = file('image/png', 2 * MB);
    expect(await shrinkImage(f, 'SITE_PHOTO')).toBe(f);
  });
});
