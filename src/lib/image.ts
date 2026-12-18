export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 Mo (limite serverless Vercel)
export const MAX_RAW_IMAGE_BYTES = 20 * 1024 * 1024; // 20 Mo avant compression

const MAX_DIMENSION_PX = 1600;
const JPEG_QUALITY = 0.84;
const SKIP_BELOW_BYTES = 300 * 1024; // 300 Ko

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export async function optimizeImageForOcr(
  file: File
): Promise<{ file: File; wasOptimized: boolean }> {
  if (
    !file.type.startsWith("image/") ||
    file.type === "image/gif" ||
    typeof document === "undefined" ||
    typeof createImageBitmap === "undefined" ||
    file.size <= SKIP_BELOW_BYTES
  ) {
    return { file, wasOptimized: false };
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { file, wasOptimized: false };
  }

  try {
    const largestSide = Math.max(bitmap.width, bitmap.height);
    const scale = largestSide > MAX_DIMENSION_PX ? MAX_DIMENSION_PX / largestSide : 1;
    const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
    const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { file, wasOptimized: false };
    }

    // Fill transparent pixels (PNG/WebP) with white before JPEG encoding.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY)
    );

    if (!blob || blob.size === 0 || blob.size >= file.size) {
      return { file, wasOptimized: false };
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "fiche";
    const optimized = new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });

    return { file: optimized, wasOptimized: true };
  } catch {
    return { file, wasOptimized: false };
  } finally {
    bitmap.close();
  }
}
