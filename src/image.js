// Image helpers: downscale for storage, fingerprint with SHA-256.
const MAX_SIDE = 1600;

export async function sha256Hex(blobOrBuffer) {
  const buf = blobOrBuffer instanceof Blob ? await blobOrBuffer.arrayBuffer() : blobOrBuffer;
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read that image.'));
    img.src = src;
  });
}

export async function blobToImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    return await loadImage(url);
  } finally {
    // revoke after decode so the element still renders if attached
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

function canvasToBlob(canvas, quality = 0.85) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/** Draws any image source onto a canvas capped at MAX_SIDE and returns a JPEG blob. */
export async function normalize(source, srcW, srcH) {
  const scale = Math.min(1, MAX_SIDE / Math.max(srcW, srcH));
  const w = Math.round(srcW * scale);
  const h = Math.round(srcH * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(source, 0, 0, w, h);
  return { blob: await canvasToBlob(canvas), width: w, height: h };
}

/**
 * Turns a captured file or canvas into a photo record payload:
 * stored JPEG, its SHA-256, and the SHA-256 of the original upload.
 */
export async function processFile(file) {
  const img = await blobToImage(file);
  const { blob, width, height } = await normalize(img, img.naturalWidth, img.naturalHeight);
  const [hash, originalHash] = await Promise.all([sha256Hex(blob), sha256Hex(file)]);
  return {
    blob,
    width,
    height,
    hash,
    originalHash,
    source: 'upload',
    fileModifiedAt: file.lastModified ? new Date(file.lastModified).toISOString() : null,
  };
}

export async function processCanvas(canvas) {
  const { blob, width, height } = await normalize(canvas, canvas.width, canvas.height);
  return { blob, width, height, hash: await sha256Hex(blob), originalHash: null, source: 'live-camera', fileModifiedAt: null };
}

export async function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
