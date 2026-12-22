import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import { MAX_FRIENDS_CHOSEN } from '@orkult/contracts/question-rules';
import type {
  AnswerQuestionRequest,
  AnswerQuestionResponse,
  AskRequest,
  AskResponse,
  CountNewsRequest,
  CountNewsResponse,
  HasQuestionsRequest,
  HasQuestionsResponse,
  ListQuestionsRequest,
  ListQuestionsResponse,
  ListToAnswerRequest,
  ListToAnswerResponse,
  QuestionsServer,
  RemoveAnswerRequest,
  RemoveAnswerResponse,
  RemoveQuestionRequest,
  RemoveQuestionResponse,
  SkipQuestionRequest,
  SkipQuestionResponse,
  ThankRequest,
  ThankResponse,
} from '@orkult/contracts/questions';
import { check, databaseId } from '@orkult/service-kit';
import { z } from 'zod';
import { QuestionsService } from './questions.service.js';

/** Generous: the length rule itself is a denial the site shows, not a malformed call. */
const text = z.string().max(20_000);
const askRequest = z.object({
  askerId: databaseId,
  text,
  label: z.string().max(1_000),
  friendIds: z.array(databaseId).max(MAX_FRIENDS_CHOSEN),
});
const answerRequest = z.object({ authorId: databaseId, questionId: z.uuid(), text });
const skipRequest = z.object({ userId: databaseId, questionId: z.uuid() });
const thankRequest = z.object({ askerId: databaseId, answerId: z.uuid(), thanked: z.boolean() });
const removeRequest = z.object({ askerId: databaseId, questionId: z.uuid() });
const removeAnswerRequest = z.object({ userId: databaseId, answerId: z.uuid() });
const pair = z.object({ askerId: databaseId, viewerId: databaseId });
/** Anything that is not a page is the first one. */
const listRequest = pair.extend({ page: z.number().int().min(1).max(10_000).catch(1) });
const personRequest = z.object({ userId: databaseId });

/** Receives the gRPC calls about questions, refuses the malformed ones and hands the rest over. */
@Controller()
export class QuestionsController implements Calls<QuestionsServer> {
  constructor(private readonly questions: QuestionsService) {}

  @GrpcMethod('Questions', 'ask')
  async ask(request: AskRequest): Promise<AskResponse> {
    const { askerId, text, label, friendIds } = check(askRequest, request);
    const asked = await this.questions.ask(askerId, text, label, friendIds);
    return {
      outcome:
        typeof asked === 'string'
          ? { $case: 'questionId', value: asked }
          : { $case: 'denial', value: asked },
    };
  }

  @GrpcMethod('Questions', 'answerQuestion')
  async answerQuestion(request: AnswerQuestionRequest): Promise<AnswerQuestionResponse> {
    const { authorId, questionId, text } = check(answerRequest, request);
    return { denial: await this.questions.answer(authorId, questionId, text) };
  }

  @GrpcMethod('Questions', 'skipQuestion')
  async skipQuestion(request: SkipQuestionRequest): Promise<SkipQuestionResponse> {
    const { userId, questionId } = check(skipRequest, request);
    await this.questions.skip(userId, questionId);
    return {};
  }

  @GrpcMethod('Questions', 'thank')
  async thank(request: ThankRequest): Promise<ThankResponse> {
    const { askerId, answerId, thanked } = check(thankRequest, request);
    await this.questions.thank(askerId, answerId, thanked);
    return {};
  }

  @GrpcMethod('Questions', 'removeQuestion')
  async removeQuestion(request: RemoveQuestionRequest): Promise<RemoveQuestionResponse> {
    const { askerId, questionId } = check(removeRequest, request);
    await this.questions.remove(askerId, questionId);
    return {};
  }

  @GrpcMethod('Questions', 'removeAnswer')
  async removeAnswer(request: RemoveAnswerRequest): Promise<RemoveAnswerResponse> {
    const { userId, answerId } = check(removeAnswerRequest, request);
    await this.questions.removeAnswer(userId, answerId);
    return {};
  }

  @GrpcMethod('Questions', 'listQuestions')
  async listQuestions(request: ListQuestionsRequest): Promise<ListQuestionsResponse> {
    const { askerId, viewerId, page } = check(listRequest, request);
    return this.questions.list(askerId, viewerId, page);
  }

  @GrpcMethod('Questions', 'listToAnswer')
  async listToAnswer(request: ListToAnswerRequest): Promise<ListToAnswerResponse> {
    return this.questions.listToAnswer(check(personRequest, request).userId);
  }

  @GrpcMethod('Questions', 'countNews')
  async countNews(request: CountNewsRequest): Promise<CountNewsResponse> {
    return this.questions.countNews(check(personRequest, request).userId);
  }

  @GrpcMethod('Questions', 'hasQuestions')
  async hasQuestions(request: HasQuestionsRequest): Promise<HasQuestionsResponse> {
    const { askerId, viewerId } = check(pair, request);
    return { any: await this.questions.hasAny(askerId, viewerId) };
  }
}
