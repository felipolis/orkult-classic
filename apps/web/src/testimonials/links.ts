/** The testimonials page of someone; one's own without an id. "written": what one wrote. */
export function testimonialsLink(of?: string | 'written'): string {
  if (of === 'written') return '/testimonials/written';
  return of ? `/testimonials?uid=${of}` : '/testimonials';
}

export function writeTestimonialLink(ownerId: string): string {
  return `/testimonials/write?uid=${ownerId}`;
}
