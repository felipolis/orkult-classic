/* Nothing here imports a gRPC service: the browser reads these rules too. */

/**
 * A password that never works without the code of the phone: NIST SP 800-63B-4 asks for 8 in
 * that case, and 15 for one that works alone. The staff's sits between them.
 */
export const MIN_STAFF_PASSWORD_LENGTH = 12;
export const MAX_STAFF_NAME_LENGTH = 60;

/** The digits of a code of the phone. */
export const CODE_LENGTH = 6;
