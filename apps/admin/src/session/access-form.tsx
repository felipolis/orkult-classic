'use client';

import { MAX_PASSWORD_LENGTH } from '@orkult/contracts/account-rules';
import { MAX_STAFF_NAME_LENGTH, MIN_STAFF_PASSWORD_LENGTH } from '@orkult/contracts/staff-rules';
import { ErrorText, FormRow, FormRows, SendOnce, SmallButton } from '@orkult/ui';
import { type ReactNode, useActionState } from 'react';
import { AccessGone } from './access-gone.tsx';
import { takeAccess } from './actions.ts';
import { CodeRow } from './login-form.tsx';

type AccessFormProps = {
  token: string;
  email: string;
  name: string;
  /** How to connect the phone, between the password and the code that proves it. */
  phone: ReactNode;
};

export function AccessForm({ token, email, name, phone }: AccessFormProps) {
  const [state, send, sending] = useActionState(takeAccess, { name });
  if (state.gone) return <AccessGone />;
  return (
    <SendOnce send={send} sending={sending}>
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <input type="hidden" name="token" value={token} />
      <FormRows buttons={<SmallButton aria-disabled={sending}>pronto, entrar</SmallButton>}>
        <FormRow label="e-mail" name="email" autoComplete="username" value={email} readOnly />
        <FormRow
          label="seu nome"
          name="name"
          autoComplete="name"
          maxLength={MAX_STAFF_NAME_LENGTH}
          defaultValue={state.name}
          hint="É como a equipe vê você."
          required
        />
        <FormRow
          label="senha"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_STAFF_PASSWORD_LENGTH}
          maxLength={MAX_PASSWORD_LENGTH}
          hint={`Pelo menos ${MIN_STAFF_PASSWORD_LENGTH} caracteres. Uma frase curta serve.`}
          required
        />
        <FormRow
          label="senha de novo"
          name="repeat"
          type="password"
          autoComplete="new-password"
          maxLength={MAX_PASSWORD_LENGTH}
          required
        />
        {phone}
        <CodeRow />
      </FormRows>
    </SendOnce>
  );
}
