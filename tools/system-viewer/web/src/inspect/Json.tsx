// Example payloads, pretty-printed with a little colour.
import { Fragment, type ReactNode } from 'react';

function render(value: unknown, indent: number): ReactNode {
  const pad = '  '.repeat(indent);
  if (value === null) return <span className="json-null">null</span>;
  if (typeof value === 'string') return <span className="json-string">"{value}"</span>;
  if (typeof value === 'number') return <span className="json-number">{value}</span>;
  if (typeof value === 'boolean') return <span className="json-bool">{String(value)}</span>;
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const simple = value.every((item) => typeof item !== 'object' || item === null);
    if (simple) {
      return (
        <>
          [
          {value.map((item, i) => (
            <Fragment key={i}>
              {i > 0 && ', '}
              {render(item, 0)}
            </Fragment>
          ))}
          ]
        </>
      );
    }
    return (
      <>
        [{'\n'}
        {value.map((item, i) => (
          <Fragment key={i}>
            {pad}
            {'  '}
            {render(item, indent + 1)}
            {i < value.length - 1 && ','}
            {'\n'}
          </Fragment>
        ))}
        {pad}]
      </>
    );
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return '{}';
    return (
      <>
        {'{\n'}
        {entries.map(([key, item], i) => (
          <Fragment key={key}>
            {pad}
            {'  '}
            <span className="json-key">{key}</span>: {render(item, indent + 1)}
            {i < entries.length - 1 && ','}
            {'\n'}
          </Fragment>
        ))}
        {pad}
        {'}'}
      </>
    );
  }
  return String(value);
}

export function Json({ value }: { value: unknown }) {
  return <pre className="json">{typeof value === 'string' ? value : render(value, 0)}</pre>;
}
