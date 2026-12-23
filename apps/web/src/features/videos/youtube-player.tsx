/** The size of the YouTube player of 2008, as in scraps. */
const PLAYER = { width: 425, height: 344 };

/** A favorite video, played from YouTube's address that keeps no cookie. */
export function YouTubePlayer({ youtubeId, title }: { youtubeId: string; title: string }) {
  return (
    <iframe
      src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}`}
      width={PLAYER.width}
      height={PLAYER.height}
      title={title}
      allowFullScreen
    />
  );
}
