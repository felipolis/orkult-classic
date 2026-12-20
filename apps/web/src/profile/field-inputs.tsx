import { type FieldSpec, fieldsOf, type Tab } from '@orkult/contracts/profile-fields';
import type { Field, FieldKey } from '@orkult/contracts/profiles';
import { FieldRow } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { getChoices } from './choices.ts';
import styles from './field-inputs.module.css';
import { optionLabeler } from './field-labels.ts';

type FieldInputsProps = {
  tab: Tab;
  /** What is filled in now. */
  current: Field[];
  /** Who sees each key now. */
  keys: FieldKey[];
};

/**
 * The rows of one tab of "editar perfil", drawn from profile-fields.ts. A key sits beside the
 * first field it covers, as the key of 2008 sat to the right of its field.
 */
export async function FieldInputs({ tab, current, keys }: FieldInputsProps) {
  const t = await getTranslations('ProfileFields');
  const label = await optionLabeler();
  const { audiences } = await getChoices();
  const valuesOf = (name: string) => current.find((field) => field.name === name)?.values ?? [];
  const placed = new Set<string>();

  return fieldsOf(tab).map((field) => {
    const id = `field-${field.name}`;
    const values = valuesOf(field.name);
    const key = field.key && !placed.has(field.key) ? field.key : undefined;
    if (key) placed.add(key);
    return (
      <FieldRow key={field.name} label={t(`labels.${field.name}`)} htmlFor={choicesId(field, id)}>
        <Input field={field} id={id} values={values} label={label} />
        {key && (
          <select
            name={`key:${key}`}
            aria-label={t('whoSees', { field: t(`labels.${field.name}`) })}
            defaultValue={keys.find((each) => each.key === key)?.audience}
          >
            {audiences.map(({ value, label: name }) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        )}
      </FieldRow>
    );
  });
}

/** A group of boxes is named by its first box. */
function choicesId(field: FieldSpec, id: string): string {
  return field.kind === 'choices' ? `${id}-0` : id;
}

type InputProps = {
  field: FieldSpec;
  id: string;
  values: string[];
  label: (field: string, option: string) => string;
};

function Input({ field, id, values, label }: InputProps) {
  const [value = ''] = values;
  switch (field.kind) {
    case 'text':
      return (
        <input
          id={id}
          name={field.name}
          defaultValue={value}
          maxLength={field.max}
          data-size="wide"
        />
      );
    case 'long':
      return (
        <textarea
          id={id}
          name={field.name}
          className={styles.long}
          defaultValue={value}
          maxLength={field.max}
          rows={3}
        />
      );
    case 'number':
      return (
        <input
          id={id}
          name={field.name}
          type="number"
          inputMode="numeric"
          className={styles.number}
          min={field.min}
          max={field.max}
          defaultValue={value}
        />
      );
    case 'choice':
      return (
        <select id={id} name={field.name} defaultValue={value} data-size="wide">
          {/* A list that starts with "não há resposta" needs no empty line of its own. */}
          {field.options[0] !== 'no-answer' && <option value="" />}
          {field.options.map((option) => (
            <option key={option} value={option}>
              {label(field.name, option)}
            </option>
          ))}
        </select>
      );
    case 'choices':
      return (
        <ul className={styles.boxes}>
          {field.options.map((option, index) => (
            <li key={option}>
              <input
                id={`${id}-${index}`}
                type="checkbox"
                name={field.name}
                value={option}
                defaultChecked={values.includes(option)}
              />
              <label htmlFor={`${id}-${index}`}>{label(field.name, option)}</label>
            </li>
          ))}
        </ul>
      );
  }
}
