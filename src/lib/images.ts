import type { PhotoDraft } from '../db';

/**
 * Downscales a picked image so it doesn't eat the device's storage.
 * Phone photos are often 4–12 MB; this keeps them around 200–500 KB.
 */
export async function resizeImage(file: Blob, maxSize = 1600, thumbSize = 480): Promise<PhotoDraft> {
  const bitmap = await loadBitmap(file);
  try {
    const full = await render(bitmap, maxSize, 0.82);
    const thumb = await render(bitmap, thumbSize, 0.75);
    return { blob: full.blob, thumb: thumb.blob, width: full.width, height: full.height };
  } finally {
    if ('close' in bitmap) bitmap.close();
  }
}

async function render(bitmap: ImageBitmap | HTMLImageElement, maxSize: number, quality: number) {
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported.');
  ctx.drawImage(bitmap, 0, 0, width, height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process the image.'))), 'image/jpeg', quality),
  );
  return { blob, width, height };
}

async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      // Respect EXIF orientation from phone cameras.
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* fall back to <img> (e.g. HEIC on some browsers) */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function resizeAll(files: FileList | File[]): Promise<{ photos: PhotoDraft[]; failed: number }> {
  const photos: PhotoDraft[] = [];
  let failed = 0;
  for (const f of Array.from(files)) {
    try {
      photos.push(await resizeImage(f));
    } catch {
      failed++;
    }
  }
  return { photos, failed };
}
