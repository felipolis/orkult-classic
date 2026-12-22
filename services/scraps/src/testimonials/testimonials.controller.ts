import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import type {
  AnswerTestimonialRequest,
  AnswerTestimonialResponse,
  CountWaitingRequest,
  CountWaitingResponse,
  ListTestimonialsRequest,
  ListTestimonialsResponse,
  ListWrittenRequest,
  ListWrittenResponse,
  RemoveTestimonialRequest,
  RemoveTestimonialResponse,
  TestimonialsServer,
  WriteTestimonialRequest,
  WriteTestimonialResponse,
} from '@orkult/contracts/testimonials';
import { check, databaseId } from '@orkult/service-kit';
import { z } from 'zod';
import { PrivacyService } from '../privacy/privacy.service.js';
import { TestimonialsService } from './testimonials.service.js';

/** Generous: the length rule itself is a denial the site shows, not a malformed call. */
const text = z.string().max(20_000);
const writeRequest = z.object({ authorId: databaseId, ownerId: databaseId, text });
const answerRequest = z.object({
  ownerId: databaseId,
  testimonialId: z.uuid(),
  accept: z.boolean(),
});
const removeRequest = z.object({ userId: databaseId, testimonialId: z.uuid() });
/** Anything that is not a page is the first one. */
const page = z.number().int().min(1).max(10_000).catch(1);
const listRequest = z.object({ ownerId: databaseId, viewerId: databaseId.optional(), page });
const writtenRequest = z.object({ authorId: databaseId, page });
const countRequest = z.object({ ownerId: databaseId });

/** Receives the gRPC calls about testimonials, refuses the malformed ones and hands the rest over. */
@Controller()
export class TestimonialsController implements Calls<TestimonialsServer> {
  constructor(
    private readonly testimonials: TestimonialsService,
    private readonly privacy: PrivacyService,
  ) {}

  @GrpcMethod('Testimonials', 'writeTestimonial')
  async writeTestimonial(request: WriteTestimonialRequest): Promise<WriteTestimonialResponse> {
    const { authorId, ownerId, text } = check(writeRequest, request);
    const result = await this.testimonials.write(authorId, ownerId, text);
    return {
      outcome:
        typeof result === 'object'
          ? { $case: 'written', value: result }
          : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Testimonials', 'answerTestimonial')
  async answerTestimonial(request: AnswerTestimonialRequest): Promise<AnswerTestimonialResponse> {
    const { ownerId, testimonialId, accept } = check(answerRequest, request);
    await this.testimonials.answer(ownerId, testimonialId, accept);
    return {};
  }

  @GrpcMethod('Testimonials', 'removeTestimonial')
  async removeTestimonial(request: RemoveTestimonialRequest): Promise<RemoveTestimonialResponse> {
    const { userId, testimonialId } = check(removeRequest, request);
    await this.testimonials.remove(userId, testimonialId);
    return {};
  }

  @GrpcMethod('Testimonials', 'listTestimonials')
  async listTestimonials(request: ListTestimonialsRequest): Promise<ListTestimonialsResponse> {
    const { ownerId, viewerId, page } = check(listRequest, request);
    if (!(await this.privacy.allows(viewerId, ownerId, 'testimonialReaders')))
      return { accepted: [], waiting: [], closed: true, acceptedTotal: 0, waitingTotal: 0 };
    return { ...(await this.testimonials.list(ownerId, viewerId, page)), closed: false };
  }

  @GrpcMethod('Testimonials', 'listWritten')
  async listWritten(request: ListWrittenRequest): Promise<ListWrittenResponse> {
    const { authorId, page } = check(writtenRequest, request);
    return this.testimonials.written(authorId, page);
  }

  @GrpcMethod('Testimonials', 'countWaiting')
  async countWaiting(request: CountWaitingRequest): Promise<CountWaitingResponse> {
    const { ownerId } = check(countRequest, request);
    return { total: await this.testimonials.countWaiting(ownerId) };
  }
}
