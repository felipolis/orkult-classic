import type messages from '../../messages/pt-BR.json';
import type { Language } from './languages.ts';

declare module 'next-intl' {
  interface AppConfig {
    Locale: Language;
    Messages: typeof messages;
  }
}
