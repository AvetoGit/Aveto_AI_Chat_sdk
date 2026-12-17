type LeadPayload = Record<string, unknown>;
/**
 * Encrypt a lead payload with the configured RSA public key (base64 SPKI).
 * Returns the encrypted envelope, or the plaintext payload when encryption is
 * not configured or unavailable.
 */
export declare function encryptLeadPayload<T extends LeadPayload>(payload: T, publicKey?: string | null): Promise<LeadPayload>;
export {};
