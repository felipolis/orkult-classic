import addFeed from './add-feed.ts';
import crushAndTeaser from './crush-and-teaser.ts';
import dailyVisitors from './daily-visitors.ts';
import editProfile from './edit-profile.ts';
import rateFriend from './rate-friend.ts';
import setStatus from './set-status.ts';
import viewProfile from './view-profile.ts';

export const flows = [viewProfile, setStatus, editProfile, rateFriend, dailyVisitors, crushAndTeaser, addFeed];
