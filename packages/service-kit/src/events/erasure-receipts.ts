import { PersonErased } from '@orkult/contracts/accounts-events';
import { ERASURES_TOPIC, type ErasingService } from '@orkult/contracts/erasures';
import { uuidFrom } from '../ids/uuid-from.js';
import { sendEvents } from './send-events.js';

/**
 * Tells Contas that this service has erased someone who left. Sent straight to Kafka, after
 * the erasing: if the send fails, the event that asked for it is read again, the erasing runs
 * again and changes nothing, and the receipt goes once more, with the same id.
 */
export function erasureReceipts(service: ErasingService) {
  const sender = sendEvents(service);
  // Without waiting: the first receipt would otherwise spend its second finding Kafka.
  void sender.warmUp([ERASURES_TOPIC]);
  return {
    async confirm(userId: string): Promise<void> {
      await sender.send({
        topic: ERASURES_TOPIC,
        key: userId,
        id: uuidFrom(`${service}/${userId}`),
        payload: PersonErased.encode({ userId, service }).finish(),
      });
    },
    close: () => sender.close(),
  };
}

export type ErasureReceipts = ReturnType<typeof erasureReceipts>;
