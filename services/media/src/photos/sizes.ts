import sharp from 'sharp';
import type { Size } from '../files/file-store.js';

/** The photo page shows up to this; the album shows the thumbs in boxes of 200 × 150. */
const BOXES: Record<Size, { width: number; height: number }> = {
  large: { width: 1024, height: 1024 },
  thumb: { width: 200, height: 150 },
};
/** A small file can still unpack into a huge picture. */
const MOST_PIXELS = 50_000_000;
const ACCEPTED = new Set(['jpeg', 'png', 'gif']);

export type Sized = { files: Record<Size, Buffer>; width: number; height: number };

/**
 * Both sizes, as JPEG, from a JPEG, PNG or GIF, turned upright as the camera said. Everything
 * else the file carried, such as where the photo was taken, is left out. Undefined when it is
 * not a photo.
 */
export async function makeSizes(image: Buffer): Promise<Sized | undefined> {
  try {
    const source = sharp(image, { limitInputPixels: MOST_PIXELS, failOn: 'error' });
    const { format } = await source.metadata();
    if (!format || !ACCEPTED.has(format)) return undefined;

    // A GIF with transparency would turn black.
    const upright = source.rotate().flatten({ background: '#ffffff' });
    const toSize = (size: Size) =>
      upright
        .clone()
        .resize(BOXES[size].width, BOXES[size].height, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });
    const [large, thumb] = await Promise.all([toSize('large'), toSize('thumb')]);
    return {
      files: { large: large.data, thumb: thumb.data },
      width: large.info.width,
      height: large.info.height,
    };
  } catch {
    return undefined;
  }
}
