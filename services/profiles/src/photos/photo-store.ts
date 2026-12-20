import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { PublicPhotos } from '@orkult/public-photos';

/** The bucket of the profile photos, which anyone may read at the address /photos of the site. */
export const PHOTOS_BUCKET = 'photos';

@Injectable()
export class PhotoStore extends PublicPhotos implements OnApplicationShutdown {
  constructor() {
    super(PHOTOS_BUCKET);
  }

  onApplicationShutdown(): void {
    this.close();
  }
}
