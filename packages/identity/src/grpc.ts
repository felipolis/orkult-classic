import { ChannelCredentials, ServerCredentials } from '@grpc/grpc-js';
import { type Identity, readIdentity } from './identity.js';

/** What a call goes with: the caller's certificate, and the authority that vouches for the other side. */
export function grpcClientCredentials(identity: Identity | undefined): ChannelCredentials {
  if (!identity) return ChannelCredentials.createInsecure();
  return ChannelCredentials.createSsl(identity.ca, identity.key, identity.cert);
}

/** What a service answers with: only whoever shows a certificate of ours gets to call. */
export function grpcServerCredentials(): ServerCredentials {
  const identity = readIdentity();
  if (!identity) return ServerCredentials.createInsecure();
  return ServerCredentials.createSsl(
    identity.ca,
    [{ private_key: identity.key, cert_chain: identity.cert }],
    true,
  );
}
