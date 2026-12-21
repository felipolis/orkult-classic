import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@orkult/contracts/account-rules';
import { ErrorText } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import type { FormState } from './actions.ts';

/** Says in the person's language what went wrong, if anything did. */
export function FormError({ error, until }: Pick<FormState, 'error' | 'until'>) {
  const t = useTranslations('FormErrors');
  return (
    error && (
      <ErrorText>
        {t(error, {
          min: MIN_PASSWORD_LENGTH,
          max: MAX_PASSWORD_LENGTH,
          until: new Date(until ?? 0),
        })}
      </ErrorText>
    )
  );
}
