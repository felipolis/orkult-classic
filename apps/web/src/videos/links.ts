/** Someone's favorite videos, or one's own; with a video, that one plays at the top. */
export function videosLink(uid?: string, videoId?: string): string {
  const query = new URLSearchParams();
  if (uid) query.set('uid', uid);
  if (videoId) query.set('v', videoId);
  const text = query.toString();
  return text ? `/videos?${text}` : '/videos';
}
