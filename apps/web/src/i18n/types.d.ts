import type { Language } from '@orkult/contracts/account-rules';
import type messages from '../../messages/pt-BR.json';

declare module 'next-intl' {
  interface AppConfig {
    Locale: Language;
    Messages: typeof messages;
  }
}
