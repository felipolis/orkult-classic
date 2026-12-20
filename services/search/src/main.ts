import { SearchService } from '@orkult/contracts/search';
import { runService } from '@orkult/service-kit';
import { OpenSearchModule } from './opensearch/opensearch.module.js';
import { SearchModule } from './search.module.js';

await runService(SearchModule, [SearchService], [OpenSearchModule]);
