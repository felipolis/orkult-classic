'use client';

import { LinkButton } from '@orkult/ui';
import { openWindow, useChat } from './chat-store.ts';
import type { ChatPerson } from './shapes.ts';

/** "chat" on a friend's profile, or "Responder com bate-papo" on a scrap: opens the window. */
export function OpenChat({ person, label }: { person: ChatPerson; label: string }) {
  const { on } = useChat();
  if (!on) return null;
  return (
    <LinkButton type="button" onClick={() => openWindow(person)}>
      {label}
    </LinkButton>
  );
}
