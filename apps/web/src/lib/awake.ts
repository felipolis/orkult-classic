import { type RefObject, useEffect, useEffectEvent, useRef, useSyncExternalStore } from 'react';

/**
 * A page shows before its scripts arrive, and what is typed or chosen until then stays on the
 * screen without React being told. The element of this ref is read once, as the page wakes up.
 */
export function useOnAwake<Field extends HTMLElement>(
  read: (field: Field) => void,
): RefObject<Field | null> {
  const field = useRef<Field>(null);
  const readNow = useEffectEvent(read);
  useEffect(() => {
    if (field.current) readNow(field.current);
  }, []);
  return field;
}

const neverChanges = () => () => {};
const onceAwake = () => true;
const onTheServer = () => false;

/** Whether the page woke up: until then, a form that only the browser can send must wait. */
export function useAwake(): boolean {
  return useSyncExternalStore(neverChanges, onceAwake, onTheServer);
}
