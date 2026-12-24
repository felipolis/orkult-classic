'use client';

import type { Role } from '@orkult/contracts/staff';
import { ErrorText, FieldRow, FormRow, FormRows, SendOnce, SmallButton } from '@orkult/ui';
import { useActionState } from 'react';
import { invite } from './actions.ts';

type InviteFormProps = {
  /** Whom whoever is signed in may invite. */
  roles: { role: Role; name: string }[];
};

export function InviteForm({ roles }: InviteFormProps) {
  const [state, send, sending] = useActionState(invite, {});
  return (
    <SendOnce send={send} sending={sending}>
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <FormRows buttons={<SmallButton aria-disabled={sending}>convidar</SmallButton>}>
        <FormRow
          label="e-mail"
          name="email"
          type="email"
          autoComplete="off"
          defaultValue={state.email}
          hint="A pessoa recebe um link para escolher a própria senha. Vale por 24 horas."
          required
        />
        <FieldRow label="papel" htmlFor="role">
          <select
            id="role"
            name="role"
            key={state.role}
            defaultValue={state.role ?? roles.at(-1)?.role}
          >
            {roles.map(({ role, name }) => (
              <option key={role} value={role}>
                {name}
              </option>
            ))}
          </select>
        </FieldRow>
      </FormRows>
    </SendOnce>
  );
}
