/**
 * @file shrinkImage.ts
 * @description Shrinks picked product photos before upload. A phone photo is
 * 3–8 MB while the storefront shows it small; on a slow connection the original
 * takes minutes to upload, and the backend rejects anything above 5 MB.
 */

/** Longest side after shrinking — enough for a full-screen view on a phone. */
const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.82;
/** Already light files are sent untouched. */
const SKIP_BELOW_BYTES = 400 * 1024;

export function fitWithin(width: number, height: number, maxEdge = MAX_EDGE) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function shrinkImage(file: File): Promise<File> {
  if (file.size <= SKIP_BELOW_BYTES) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    // JPEG has no transparency; without this a transparent PNG turns black.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
    );
    if (!blob || blob.size >= file.size) return file;
    // The backend checks that extension, content type and real content agree.
    const name = `${file.name.replace(/\.[^.]+$/, "")}.jpg`;
    return new File([blob], name, { type: "image/jpeg" });
  } catch {
    // Not decodable here: send the original and let the backend judge it.
    return file;
  }
}

/** One at a time: decoding several full-size photos together can exhaust a phone's memory. */
export async function shrinkImages(files: File[]): Promise<File[]> {
  const result: File[] = [];
  for (const file of files) result.push(await shrinkImage(file));
  return result;
}
