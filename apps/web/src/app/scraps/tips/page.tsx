import { SCRAP_COLORS, SCRAP_SMILEYS, SMILEYS_AT } from '@orkult/contracts/scrap-rules';
import type { Metadata } from 'next';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { SitePage } from '../../../page/site-page.tsx';
import styles from './tips.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('ScrapTips');
  return { title: t('title') };
}

/** "dicas de recados": what can be typed in a scrap, and how it looks. */
export default async function ScrapTipsPage() {
  const t = await getTranslations('ScrapTips');
  const styleExamples = [
    { tag: 'b', label: t('bold') },
    { tag: 'i', label: t('italic') },
    { tag: 'u', label: t('underline') },
  ] as const;
  const head = (
    <thead>
      <tr>
        <th>{t('youType')}</th>
        <th>{t('looks')}</th>
      </tr>
    </thead>
  );
  return (
    <SitePage title={t('title')}>
      <p>{t('intro')}</p>
      <h2 className={styles.heading}>{t('stylesTitle')}</h2>
      <table className={styles.table}>
        {head}
        <tbody>
          {styleExamples.map(({ tag: Tag, label }) => (
            <tr key={Tag}>
              <td>
                <code>
                  [{Tag}]{label}[/{Tag}]
                </code>
              </td>
              <td>
                <Tag>{label}</Tag>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2 className={styles.heading}>{t('colorsTitle')}</h2>
      <ul className={styles.colors}>
        {SCRAP_COLORS.map((color) => (
          <li key={color}>
            <code>
              [{color}]{t('colorExample')}[/{color}]
            </code>{' '}
            <span style={{ color }}>{t('colorExample')}</span>
          </li>
        ))}
      </ul>
      <h2 className={styles.heading}>{t('smileysTitle')}</h2>
      <ul className={styles.smileys}>
        {SCRAP_SMILEYS.map(({ code, name }) => (
          <li key={name}>
            <Image src={`${SMILEYS_AT}/${name}.png`} width={19} height={19} alt="" />
            <code>{code}</code>
          </li>
        ))}
      </ul>
      <h2 className={styles.heading}>{t('htmlTitle')}</h2>
      <p>{t('html')}</p>
    </SitePage>
  );
}
