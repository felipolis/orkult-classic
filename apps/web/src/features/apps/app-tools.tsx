import { LinkButton } from '@orkult/ui';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import wrenchIcon from '@/features/people/icons/wrench.png';
import { removeApp } from './actions.ts';
import trashIcon from './icons/trash.png';
import { myAppsLink } from './links.ts';

type AppToolsProps = {
  appId: string;
  /** Where removing it goes back to. */
  back: 'profile' | 'mine';
};

/** The wrench and the trash at the top right of one's own app, on its page and on the profile. */
export async function AppTools({ appId, back }: AppToolsProps) {
  const t = await getTranslations('AppTools');
  return (
    <>
      <a href={myAppsLink} title={t('settings')}>
        <Image src={wrenchIcon} width={16} height={16} alt={t('settings')} />
      </a>
      <form action={removeApp}>
        <input type="hidden" name="id" value={appId} />
        <input type="hidden" name="back" value={back} />
        <LinkButton title={t('remove')}>
          <Image src={trashIcon} width={16} height={16} alt={t('remove')} />
        </LinkButton>
      </form>
    </>
  );
}
