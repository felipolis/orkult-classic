import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@orkult/contracts/account-rules';
import { FormRow } from '@orkult/ui';
import { useTranslations } from 'next-intl';

/** A password being chosen, typed twice because nobody sees what they type. */
export function NewPasswordRows() {
  const t = useTranslations('Fields');
  const rules = {
    type: 'password',
    autoComplete: 'new-password',
    minLength: MIN_PASSWORD_LENGTH,
    maxLength: MAX_PASSWORD_LENGTH,
    required: true,
  };
  return (
    <>
      <FormRow
        name="password"
        label={t('password')}
        hint={t('passwordHint', { min: MIN_PASSWORD_LENGTH })}
        {...rules}
      />
      <FormRow name="repeated" label={t('repeatPassword')} {...rules} />
    </>
  );
}
