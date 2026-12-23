import { type ServerUnaryCall, status } from '@grpc/grpc-js';
import { type CanActivate, type ExecutionContext, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { CALLERS } from '@orkult/contracts/callers';
import { HealthService } from '@orkult/contracts/health';
import { nameIn, readIdentity } from '@orkult/identity';

/**
 * Lets in only the callers this service has, each known by its certificate: a piece someone took
 * over reaches what it reached before, and nothing else. Whether a service is well is no secret.
 */
export class CallersGuard implements CanActivate {
  private readonly logger = new Logger(CallersGuard.name);
  private readonly callers: ReadonlySet<string> | undefined;

  constructor() {
    const identity = readIdentity();
    this.callers = identity && callersOf(identity.name);
  }

  canActivate(context: ExecutionContext): boolean {
    if (!this.callers) return true;
    const call = context.getArgByIndex<ServerUnaryCall<unknown, unknown>>(2);
    if (call.getPath() === HealthService.check.path) return true;
    const caller = nameIn(call.getAuthContext()?.sslPeerCertificate);
    if (caller && this.callers.has(caller)) return true;
    this.logger.warn(`${caller ?? 'Someone without a name'} may not call ${call.getPath()}`);
    throw new RpcException({ code: status.PERMISSION_DENIED, message: 'Not one of the callers' });
  }
}

function callersOf(name: string): ReadonlySet<string> {
  const callers = CALLERS[name];
  if (!callers) throw new Error(`"${name}", the name in the certificate, is not a service`);
  return new Set(callers);
}
