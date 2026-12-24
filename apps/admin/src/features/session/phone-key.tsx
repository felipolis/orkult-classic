import { encode } from 'uqr';
import styles from './phone-key.module.css';

type PhoneKeyProps = {
  /** What the QR code says to the app of codes. */
  address: string;
  /** The same key, to type where there is no camera. */
  codeKey: string;
};

/** How to connect the phone: a QR code for its camera, or the key to type. */
export function PhoneKey({ address, codeKey }: PhoneKeyProps) {
  const { data, size } = encode(address, { border: 2 });
  const squares = data.flatMap((row, y) =>
    row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : [])),
  );
  return (
    <div className={styles.phone}>
      <svg
        className={styles.code}
        viewBox={`0 0 ${size} ${size}`}
        shapeRendering="crispEdges"
        role="img"
        aria-label="código QR para o aplicativo de códigos"
      >
        <path d={squares.join('')} />
      </svg>
      <div className={styles.steps}>
        <p>
          <b>Ligue o seu telefone</b>
        </p>
        <ol>
          <li>Abra um aplicativo de códigos, como Google Authenticator, Authy ou 1Password.</li>
          <li>Leia este desenho com ele.</li>
          <li>Digite abaixo os números que ele mostrar.</li>
        </ol>
        <p>
          Sem câmera? Digite esta chave no aplicativo:
          <br />
          <code className={styles.key}>{codeKey.match(/.{1,4}/g)?.join(' ')}</code>
        </p>
      </div>
    </div>
  );
}
