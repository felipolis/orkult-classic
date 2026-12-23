'use client';

import { SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { DialogBox } from './dialog-box.tsx';
import styles from './link-warning.module.css';

/**
 * "Tem certeza de que deseja visitar este site?" (the "LinkInterstitial" of the 2008 scripts):
 * asked before a link someone wrote takes the person out of Orkult, with the address it really
 * goes to. Those links, and only those, carry "nofollow". One listener hears them all, wherever
 * they are, in the text of a scrap as in a feed.
 */
export function LinkWarning() {
  const t = useTranslations('LinkWarning');
  const [address, setAddress] = useState<string>();

  useEffect(() => {
    const ask = (event: MouseEvent) => {
      // The right button opens the browser's own menu: it goes nowhere yet.
      if (event.button === 2 || !(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[href][rel~="nofollow"]');
      if (!link || link.origin === window.location.origin) return;
      event.preventDefault();
      setAddress(link.href);
    };
    document.addEventListener('click', ask);
    // The middle button, which opens another tab, is not a "click".
    document.addEventListener('auxclick', ask);
    return () => {
      document.removeEventListener('click', ask);
      document.removeEventListener('auxclick', ask);
    };
  }, []);

  if (!address) return null;
  const close = () => setAddress(undefined);
  return (
    <DialogBox title={t('warning')} onCancel={close}>
      <p className={styles.address}>{address}</p>
      <div className={styles.buttons}>
        <SmallButton
          type="button"
          onClick={() => {
            window.open(address, '_blank', 'noopener,noreferrer');
            close();
          }}
        >
          {t('continue')}
        </SmallButton>
        <SmallButton type="button" onClick={close}>
          {t('cancel')}
        </SmallButton>
      </div>
    </DialogBox>
  );
}
