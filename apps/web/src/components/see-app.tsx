import Image, { type StaticImageData } from 'next/image';
import { useTranslations } from 'next-intl';
import styles from './see-app.module.css';

/** "ver o aplicativo inteiro »", after its icon: photos and videos counted as apps too. */
export function SeeApp({ icon, href }: { icon: StaticImageData; href: string }) {
  const t = useTranslations('Box');
  return (
    <span className={styles.see}>
      <Image src={icon} width={16} height={16} alt="" />
      <a href={href}>{t('seeApp')}</a>
    </span>
  );
}
