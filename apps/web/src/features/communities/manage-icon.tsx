import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import wrenchIcon from '@/features/people/icons/wrench.png';
import { type CommunityView, manages } from './community.ts';
import { memberLink } from './links.ts';
import styles from './manage-icon.module.css';

type ManageIconProps = { view: CommunityView; userId: string; name: string };

/**
 * The icon beside a member's name, in the list of members, the forum and the events, which opens
 * the page to manage them (Help 16608, 2008; there a pencil). Only above that person.
 */
export async function ManageIcon({ view, userId, name }: ManageIconProps) {
  if (!manages(view, userId)) return null;
  const label = (await getTranslations('ManageMember'))('manage', { name });
  return (
    <a className={styles.manage} href={memberLink(view.community.id, userId)} title={label}>
      <Image src={wrenchIcon} width={12} height={12} alt={label} />
    </a>
  );
}
