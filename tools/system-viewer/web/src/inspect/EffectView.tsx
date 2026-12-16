// What a packet changed at its target, drawn the way that piece stores it.
import type { Effect } from '../../../model/schema.ts';

export function EffectView({ effect }: { effect: Effect }) {
  switch (effect.type) {
    case 'row':
      return (
        <div className="effect">
          <div className="effect-title">+1 linha em {effect.table}</div>
          <table className="mini-table">
            <tbody>
              {Object.entries(effect.row).map(([key, value]) => (
                <tr key={key}>
                  <th>{key}</th>
                  <td>{String(value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'delete':
      return (
        <div className="effect">
          <div className="effect-title">apagado em {effect.table}</div>
          <code>{effect.key}</code>
        </div>
      );
    case 'append':
      return (
        <div className="effect">
          <div className="effect-title">entrou no tópico {effect.topic}</div>
          <div className="effect-grid">
            <span>partição</span>
            <b>{effect.partition}</b>
            <span>offset</span>
            <b>{effect.offset.toLocaleString('pt-BR')}</b>
            {effect.key && (
              <>
                <span>chave</span>
                <b>{effect.key}</b>
              </>
            )}
          </div>
        </div>
      );
    case 'cache':
      return (
        <div className="effect">
          <div className="effect-title">
            {effect.op.toUpperCase()} {effect.key}
          </div>
          {effect.value && <code>{effect.value}</code>}
        </div>
      );
    case 'index':
      return (
        <div className="effect">
          <div className="effect-title">indexado em {effect.index}</div>
          <code>{effect.doc}</code>
        </div>
      );
    case 'file':
      return (
        <div className="effect">
          <div className="effect-title">arquivo no bucket {effect.bucket}</div>
          <code>
            {effect.key}
            {effect.size ? ` · ${effect.size}` : ''}
          </code>
        </div>
      );
    case 'checks':
      return (
        <div className="effect">
          <div className="effect-title">checagens</div>
          <ul className="checks">
            {effect.checks.map((check) => (
              <li key={check}>{check}</li>
            ))}
          </ul>
        </div>
      );
    case 'crypto':
      return (
        <div className="effect">
          <div className="effect-title">🔒 {effect.op}</div>
          <p className="effect-note">{effect.note}</p>
        </div>
      );
  }
}
