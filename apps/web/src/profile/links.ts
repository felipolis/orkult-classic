/** "fãs": who became a fan of someone; one's own without an id. */
export function fansLink(uid?: string, page = 1): string {
  const query = new URLSearchParams({
    ...(uid ? { uid } : {}),
    ...(page > 1 ? { page: String(page) } : {}),
  }).toString();
  return query ? `/fans?${query}` : '/fans';
}

/** The contact tab of "editar perfil", with the box that changes the main e-mail open or not. */
export function contactEmailLink(changing = false): string {
  return `/profile/edit?tab=contact${changing ? '&email=edit' : ''}#contact-email`;
}
