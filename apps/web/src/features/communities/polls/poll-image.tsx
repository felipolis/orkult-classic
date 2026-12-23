import type { PollOption } from '@orkult/contracts/communities';
import Image from 'next/image';
import styles from './poll-image.module.css';

/** The image beside an option, if its author chose one. */
export function PollImage({ option }: { option: PollOption }) {
  if (!option.image) return null;
  return (
    <Image
      className={styles.image}
      src={option.image.small}
      width={60}
      height={60}
      alt=""
      // Comunidades made it the right size: there is nothing for Next to do.
      unoptimized
    />
  );
}
