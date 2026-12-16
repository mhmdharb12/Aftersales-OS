/**
 * Shrinks a phone photo before upload: about 100 KB instead of several MB.
 * Longest side at most 1280 px, JPEG; lowers the quality (then the size) until it fits.
 * Runs in the browser only.
 */
const TARGET = 110 * 1024;

async function decode(file: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    // Turns the photo upright from its EXIF orientation.
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Older WebViews: decode through an <img>.
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return Object.assign(img, { width: img.naturalWidth, height: img.naturalHeight });
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

const toJpeg = (c: HTMLCanvasElement, q: number) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("encode failed"))), "image/jpeg", q));

export async function compressPhoto(file: Blob, maxSide = 1280, target = TARGET): Promise<Blob> {
  const img = await decode(file);
  let side = Math.min(maxSide, Math.max(img.width, img.height));
  let best: Blob | null = null;
  for (let round = 0; round < 4; round++) {
    const s = side / Math.max(img.width, img.height);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * s));
    c.height = Math.max(1, Math.round(img.height * s));
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff"; // transparent PNGs become white, not black
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.75, 0.62, 0.5]) {
      best = await toJpeg(c, q);
      if (best.size <= target) return best;
    }
    side = Math.round(side * 0.8);
  }
  return best!;
}
