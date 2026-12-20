import { finishUpload, startUpload, type UploadError, type UploadInto } from './actions.ts';

/**
 * Sends one photo from the browser: Mídia signs an address for it alone, the file goes there
 * straight, and Mídia is told it arrived. "failed": the bucket or the site did not answer.
 */
export async function sendPhoto(
  into: UploadInto,
  file: File,
): Promise<{ photoId: string } | { error: UploadError | 'failed' }> {
  try {
    const upload = await startUpload(into, file.type, file.size);
    if ('error' in upload) return upload;
    const answer = await fetch(upload.address, { method: 'PUT', body: file });
    if (!answer.ok) return { error: 'failed' };
    await finishUpload(upload.photoId);
    return { photoId: upload.photoId };
  } catch {
    return { error: 'failed' };
  }
}
