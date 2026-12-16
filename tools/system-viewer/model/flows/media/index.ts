import addYoutubeVideo from './add-youtube-video.ts';
import commentPhoto from './comment-photo.ts';
import shareAlbum from './share-album.ts';
import tagFriend from './tag-friend.ts';
import uploadPhotos from './upload-photos.ts';

export const flows = [uploadPhotos, commentPhoto, tagFriend, addYoutubeVideo, shareAlbum];
