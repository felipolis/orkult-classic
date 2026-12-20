import 'server-only';
import { type TestimonialsServer, TestimonialsService } from '@orkult/contracts/testimonials';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

/** The testimonials, served by Recados beside the scrapbooks. */
export const testimonials = lazyService<TestimonialsServer>(
  TestimonialsService,
  () => readSettings().SCRAPS_ADDRESS,
);
