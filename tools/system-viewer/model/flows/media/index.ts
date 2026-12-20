import addYoutubeVideo from './add-youtube-video.ts';
import commentPhoto from './comment-photo.ts';
import scrapPhoto from './scrap-photo.ts';
import shareAlbum from './share-album.ts';
import tagFriend from './tag-friend.ts';
import uploadPhotos from './upload-photos.ts';

export const flows = [uploadPhotos, scrapPhoto, commentPhoto, tagFriend, addYoutubeVideo, shareAlbum];
