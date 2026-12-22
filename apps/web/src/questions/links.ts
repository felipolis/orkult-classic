/** "Pergunte aos amigos" of someone; one's own without an id. */
export function questionsLink(uid?: string, page = 1): string {
  const query = new URLSearchParams();
  if (uid) query.set('uid', uid);
  if (page > 1) query.set('page', String(page));
  return query.size > 0 ? `/questions?${query}` : '/questions';
}

/** One's own page right after asking: it says so, and the form starts empty again. */
export function askedLink(questionId: string): string {
  return `/questions?asked=${questionId}`;
}
