import type { Language } from '@orkult/contracts/account-rules';
import type { ReportableKind } from '@orkult/contracts/moderation-rules';
import { ContentKind } from '@orkult/contracts/reports';

/** What the e-mail to whoever reported calls what they reported. */
export const REPORTED: Record<Language, Record<ReportableKind, string>> = {
  'pt-BR': {
    [ContentKind.CONTENT_KIND_PROFILE]: 'um perfil',
    [ContentKind.CONTENT_KIND_COMMUNITY]: 'uma comunidade',
    [ContentKind.CONTENT_KIND_PHOTO]: 'uma foto',
    [ContentKind.CONTENT_KIND_SCRAP]: 'um recado como spam',
    [ContentKind.CONTENT_KIND_TOPIC]: 'um tópico como spam',
    [ContentKind.CONTENT_KIND_POLL]: 'uma enquete como spam',
    [ContentKind.CONTENT_KIND_COMMUNITY_EVENT]: 'um evento como spam',
    [ContentKind.CONTENT_KIND_MESSAGE]: 'uma mensagem como spam',
    [ContentKind.CONTENT_KIND_FRIEND_REQUEST]: 'um pedido de amizade como spam',
    [ContentKind.CONTENT_KIND_CONVERSATION]: 'uma conversa no bate-papo',
    [ContentKind.CONTENT_KIND_APP]: 'um aplicativo',
  },
  en: {
    [ContentKind.CONTENT_KIND_PROFILE]: 'a profile',
    [ContentKind.CONTENT_KIND_COMMUNITY]: 'a community',
    [ContentKind.CONTENT_KIND_PHOTO]: 'a photo',
    [ContentKind.CONTENT_KIND_SCRAP]: 'a scrap as spam',
    [ContentKind.CONTENT_KIND_TOPIC]: 'a topic as spam',
    [ContentKind.CONTENT_KIND_POLL]: 'a poll as spam',
    [ContentKind.CONTENT_KIND_COMMUNITY_EVENT]: 'an event as spam',
    [ContentKind.CONTENT_KIND_MESSAGE]: 'a message as spam',
    [ContentKind.CONTENT_KIND_FRIEND_REQUEST]: 'a friend request as spam',
    [ContentKind.CONTENT_KIND_CONVERSATION]: 'a chat conversation',
    [ContentKind.CONTENT_KIND_APP]: 'an application',
  },
};
