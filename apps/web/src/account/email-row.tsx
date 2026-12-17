import { MAX_EMAIL_LENGTH } from '@orkult/contracts/account-rules';
import { FormRow } from '@orkult/ui';
import { useTranslations } from 'next-intl';

export function EmailRow({ typed }: { typed: string | undefined }) {
  const t = useTranslations('Fields');
  return (
    <FormRow
      name="email"
      label={t('email')}
      type="email"
      autoComplete="username"
      maxLength={MAX_EMAIL_LENGTH}
      defaultValue={typed}
      required
    />
  );
}
