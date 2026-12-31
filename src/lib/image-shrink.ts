/** Makes large photos smaller in the browser before upload. The server still checks every file. */
import type { FilePurpose } from './files';

const MAX_SIDE = 2000;
const JPEG_QUALITY = 0.82;
/** Smaller photos upload quickly enough as they are. */
const SHRINK_ABOVE_BYTES = 1024 * 1024;

export function shrinkSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

async function toJpeg(file: File): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const { width, height } = shrinkSize(bitmap.width, bitmap.height);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // JPEG has no transparency: without this, see-through areas turn black.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    return await new Promise((done) => canvas.toBlob(done, 'image/jpeg', JPEG_QUALITY));
  } finally {
    bitmap.close();
  }
}

/**
 * The file to upload: a smaller JPEG for a large photo, otherwise the file itself. PDFs and the
 * letterhead logo (which may be see-through) are never changed.
 */
export async function shrinkImage(file: File, purpose: FilePurpose): Promise<File> {
  if (purpose === 'LETTERHEAD_LOGO') return file;
  if (!file.type.startsWith('image/') || file.size <= SHRINK_ABOVE_BYTES) return file;
  try {
    const blob = await toJpeg(file);
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]*$/, '')}.jpg`, { type: 'image/jpeg' });
  } catch {
    // Not a readable picture: send it unchanged and let the server say why it is refused.
    return file;
  }
}
