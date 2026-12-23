/** A field of a form, as text. Anyone can send anything, so whatever is not text is empty. */
export function read(form: FormData, field: string): string {
  const value = form.get(field);
  return typeof value === 'string' ? value : '';
}

/** Every value of a field that may come many times, such as checked boxes. */
export function readAll(form: FormData, field: string): string[] {
  return form.getAll(field).filter((value) => typeof value === 'string');
}
