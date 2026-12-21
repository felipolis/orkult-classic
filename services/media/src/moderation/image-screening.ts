import { Injectable } from '@nestjs/common';

/**
 * Where a check against known illegal images plugs in: Google promised the CPI an automatic
 * filter of child-abuse images in July 2008. The lists of such images are given only to
 * platforms under agreement, so Orkult has none, and every photo passes until one is plugged in
 * here. A photo it catches is refused and goes to the staff, held for the authorities.
 */
@Injectable()
export class ImageScreening {
  async isKnownIllegal(_original: Buffer): Promise<boolean> {
    return false;
  }
}
