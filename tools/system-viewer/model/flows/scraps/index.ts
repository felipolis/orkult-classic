import sendScrap from './send-scrap.ts';
import replyScrap from './reply-scrap.ts';
import deleteScraps from './delete-scraps.ts';
import writeTestimonial from './write-testimonial.ts';
import askFriends from './ask-friends.ts';
import reportSpam from './report-spam.ts';
import scrapAlert from './scrap-alert.ts';

export const flows = [sendScrap, scrapAlert, replyScrap, deleteScraps, writeTestimonial, askFriends, reportSpam];
