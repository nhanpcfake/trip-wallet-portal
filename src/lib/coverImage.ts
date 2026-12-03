const MAX_LONG_EDGE = 1280;
const TARGET_MAX_BYTES = 200 * 1024;
const TARGET_ASPECT = 16 / 9;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Không thể đọc ảnh.'));
    reader.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể tải ảnh.'));
    img.src = src;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Không thể nén ảnh JPEG.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality,
    );
  });
}

export async function compressCoverToJpeg16x9(file: File): Promise<{
  blob: Blob;
  dataUrl: string;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;

    if (!srcW || !srcH) {
      throw new Error('Ảnh không hợp lệ.');
    }

    // Center-crop to 16:9
    const srcAspect = srcW / srcH;
    let cropX = 0;
    let cropY = 0;
    let cropW = srcW;
    let cropH = srcH;

    if (srcAspect > TARGET_ASPECT) {
      cropW = Math.round(srcH * TARGET_ASPECT);
      cropX = Math.round((srcW - cropW) / 2);
    } else if (srcAspect < TARGET_ASPECT) {
      cropH = Math.round(srcW / TARGET_ASPECT);
      cropY = Math.round((srcH - cropH) / 2);
    }

    const outW = Math.min(MAX_LONG_EDGE, cropW);
    const outH = Math.max(1, Math.round(outW / TARGET_ASPECT));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
    }

    ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, outW, outH);

    let quality = 0.86;
    let blob = await canvasToJpegBlob(canvas, quality);

    while (blob.size > TARGET_MAX_BYTES && quality > 0.36) {
      quality -= 0.1;
      blob = await canvasToJpegBlob(canvas, quality);
    }

    // If still larger than 200KB, downscale dimensions slightly
    if (blob.size > TARGET_MAX_BYTES) {
      canvas.width = 960;
      canvas.height = 540;
      ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, 960, 540);
      blob = await canvasToJpegBlob(canvas, 0.72);
    }

    const dataUrl = await blobToDataUrl(blob);
    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function dataUrlToJpegBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = /data:([^;]+);/.exec(header);
  const mime = mimeMatch?.[1] ?? 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}
