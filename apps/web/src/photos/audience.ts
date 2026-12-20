import { AlbumAudience } from '@orkult/contracts/media';
import type { AudienceName } from './album-form.tsx';

const NAMES: Partial<Record<AlbumAudience, AudienceName>> = {
  [AlbumAudience.ALBUM_AUDIENCE_EVERYONE]: 'everyone',
  [AlbumAudience.ALBUM_AUDIENCE_FRIENDS]: 'friends',
  [AlbumAudience.ALBUM_AUDIENCE_CHOSEN]: 'chosen',
};

/** Who may see an album, as the forms and texts name it; one unknown reads as the strictest. */
export function audienceName(audience: AlbumAudience | undefined): AudienceName {
  return (audience !== undefined && NAMES[audience]) || 'chosen';
}
