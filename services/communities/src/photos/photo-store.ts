import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { PublicPhotos } from '@orkult/public-photos';

/** The bucket of the community photos, which anyone may read at the address /community-photos. */
const BUCKET = 'community-photos';

@Injectable()
export class PhotoStore extends PublicPhotos implements OnApplicationShutdown {
  constructor() {
    super(BUCKET);
  }

  onApplicationShutdown(): void {
    this.close();
  }
}
