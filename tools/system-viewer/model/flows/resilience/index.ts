import consumerCatchUp from './consumer-catch-up.ts';
import emailNoDuplicate from './email-no-duplicate.ts';
import geocodingOff from './geocoding-off.ts';
import kafkaDown from './kafka-down.ts';
import searchDown from './search-down.ts';
import sseReconnect from './sse-reconnect.ts';

export const flows = [kafkaDown, consumerCatchUp, emailNoDuplicate, sseReconnect, searchDown, geocodingOff];
