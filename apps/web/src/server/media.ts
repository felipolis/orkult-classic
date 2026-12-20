import 'server-only';
import { type MediaServer, MediaService } from '@orkult/contracts/media';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

/** The Mídia service: albums, photos, tags, photo comments and favorite videos. */
export const media = lazyService<MediaServer>(MediaService, () => readSettings().MEDIA_ADDRESS);
