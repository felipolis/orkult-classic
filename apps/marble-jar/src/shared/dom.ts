/** What an element is made of: text, other elements, or nothing where a condition failed. */
export type Child = Node | string | number | false | null | undefined;

type Listeners = Partial<{
  [Name in keyof HTMLElementEventMap]: (event: HTMLElementEventMap[Name]) => void;
}>;

type Props = {
  className?: string;
  /** Attributes such as href, type or aria-label; false or undefined leaves one out. */
  attrs?: Record<string, string | false | undefined>;
  on?: Listeners;
};

/**
 * An element with its text and children. Text always goes in as text, never as HTML: what one
 * person wrote can never become markup on another's screen.
 */
export function h<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  if (props.className) element.className = props.className;
  for (const [name, value] of Object.entries(props.attrs ?? {})) {
    if (value !== false && value !== undefined) element.setAttribute(name, value);
  }
  for (const [name, listener] of Object.entries(props.on ?? {})) {
    element.addEventListener(name, listener as EventListener);
  }
  element.append(...nodesOf(children));
  return element;
}

/** Puts these children in place of everything the element had. */
export function show(into: Element, ...children: Child[]): void {
  into.replaceChildren(...nodesOf(children));
}

function nodesOf(children: Child[]): (Node | string)[] {
  return children.flatMap((child) => {
    if (child === false || child === null || child === undefined) return [];
    return typeof child === 'number' ? [String(child)] : [child];
  });
}
