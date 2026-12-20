import sharp from 'sharp';

/** The largest picture shown: the photo of a profile or of a community. */
const LARGE_PX = 200;
/** Friends' grids and lists. */
const SMALL_PX = 80;
/** A small file can still unpack into a huge picture. */
const MOST_PIXELS = 25_000_000;
const ACCEPTED = new Set(['jpeg', 'png', 'gif']);

export type PhotoSizes = { large: Buffer; small: Buffer };

/**
 * Makes the two sizes, as JPEG, from a JPEG, PNG or GIF. Everything else the file carries,
 * such as where the photo was taken, is left out. Undefined when it is not a photo.
 */
export async function resize(image: Buffer): Promise<PhotoSizes | undefined> {
  try {
    const source = sharp(image, { limitInputPixels: MOST_PIXELS, failOn: 'error' });
    const { format } = await source.metadata();
    if (!format || !ACCEPTED.has(format)) return undefined;

    // A GIF with transparency would turn black.
    const upright = source.rotate().flatten({ background: '#ffffff' });
    const toSize = (side: number) =>
      upright
        .clone()
        .resize(side, side, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85, mozjpeg: true })
        .toBuffer();
    const [large, small] = await Promise.all([toSize(LARGE_PX), toSize(SMALL_PX)]);
    return { large, small };
  } catch {
    return undefined;
  }
}
