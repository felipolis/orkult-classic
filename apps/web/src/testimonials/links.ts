/** The testimonials page of someone; one's own without an id. "written": what one wrote. */
export function testimonialsLink(of?: string | 'written', page = 1): string {
  const query = new URLSearchParams();
  if (of && of !== 'written') query.set('uid', of);
  if (page > 1) query.set('page', String(page));
  const path = of === 'written' ? '/testimonials/written' : '/testimonials';
  return query.size > 0 ? `${path}?${query}` : path;
}

export function writeTestimonialLink(ownerId: string): string {
  return `/testimonials/write?uid=${ownerId}`;
}
