import indexProfileChange from './index-profile-change.ts';
import rebuildIndex from './rebuild-index.ts';
import searchAllTabs from './search-all-tabs.ts';
import searchPeople from './search-people.ts';

export const flows = [searchPeople, searchAllTabs, indexProfileChange, rebuildIndex];
