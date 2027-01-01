import type { SkincareMimeType } from '../types/skincare';

export interface CompressedImageResult {
  mimeType: SkincareMimeType;
  dataUrl: string;
  base64Body: string;
  approxBytes: number;
}

const ACCEPTED_INPUT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_STORED_DATA_URL_LENGTH = 720_000; // comfortably under Firestore rule ceiling of 750,000

export function validateImageFile(file: File): string | null {
  if (!ACCEPTED_INPUT_TYPES.has(file.type)) {
    return 'Please choose a JPEG, PNG, or WebP photograph.';
  }
  if (file.size > 15 * 1024 * 1024) {
    return 'Please choose a photograph smaller than 15 MB.';
  }
  return null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image.'));
    img.src = dataUrl;
  });
}

/**
 * Compresses a user-selected photograph on an offscreen canvas so it fits
 * privately inside a dedicated Firestore document (< 720 KB data URL).
 */
export async function compressImageForStorage(
  file: File,
  maxDimension = 1080
): Promise<CompressedImageResult> {
  const err = validateImageFile(file);
  if (err) throw new Error(err);

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height / width) * maxDimension);
      width = maxDimension;
    } else {
      width = Math.round((width / height) * maxDimension);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing is not supported in this browser.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const preferredMime: SkincareMimeType = 'image/jpeg';
  let quality = 0.82;
  let dataUrl = canvas.toDataURL(preferredMime, quality);

  while (dataUrl.length > MAX_STORED_DATA_URL_LENGTH && quality > 0.35) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL(preferredMime, quality);
  }

  if (dataUrl.length > MAX_STORED_DATA_URL_LENGTH) {
    const scale = 0.72;
    canvas.width = Math.max(1, Math.round(canvas.width * scale));
    canvas.height = Math.max(1, Math.round(canvas.height * scale));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    dataUrl = canvas.toDataURL(preferredMime, 0.68);
  }

  if (dataUrl.length > MAX_STORED_DATA_URL_LENGTH) {
    throw new Error('This photograph is still too large after compression. Try cropping closer to the label.');
  }

  const base64Body = dataUrl.split(',')[1] || '';
  const approxBytes = Math.round((base64Body.length * 3) / 4);
  return { mimeType: preferredMime, dataUrl, base64Body, approxBytes };
}

/**
 * Prepares a higher-resolution copy (<= 1600px) solely for sending to Gemini Vision OCR
 * so tiny ingredient print remains legible while staying well under the 4 MB server ceiling.
 */
export async function compressImageForVision(file: File): Promise<CompressedImageResult> {
  const err = validateImageFile(file);
  if (err) throw new Error(err);

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const maxDim = 1600;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxDim || height > maxDim) {
    if (width >= height) {
      height = Math.round((height / width) * maxDim);
      width = maxDim;
    } else {
      width = Math.round((width / height) * maxDim);
      height = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing is not supported in this browser.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const mimeType: SkincareMimeType = 'image/jpeg';
  const dataUrl = canvas.toDataURL(mimeType, 0.86);
  const base64Body = dataUrl.split(',')[1] || '';
  const approxBytes = Math.round((base64Body.length * 3) / 4);
  return { mimeType, dataUrl, base64Body, approxBytes };
}
