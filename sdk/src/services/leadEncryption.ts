// Encrypts the lead form payload in the browser before it leaves the page.
//
// The backend holds the RSA private key; the public key passed via widget
// config is safe to ship to every visitor. A random AES-256-GCM key encrypts
// the JSON, and that key is wrapped with RSA-OAEP/SHA-256. Only ciphertext
// crosses the network, so proxy/APM logs never contain the visitor's name,
// email or phone number.
//
// If the public key is missing or Web Crypto is unavailable, the payload is
// sent as-is so the form keeps working. Backends that require encryption
// should reject plaintext payloads on their side.

type LeadPayload = Record<string, unknown>;

type EncryptedLeadEnvelope = {
  encrypted_lead: {
    v: 1;
    alg: "RSA-OAEP-256+A256GCM";
    key: string;
    iv: string;
    data: string;
  };
};

const ALGORITHM = "RSA-OAEP-256+A256GCM" as const;

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary);
}

let warnedEncryptionUnavailable = false;

function fallback(payload: LeadPayload, reason: string): LeadPayload {
  if (!warnedEncryptionUnavailable) {
    console.warn(`Lead encryption is unavailable (${reason}); sending plaintext.`);
    warnedEncryptionUnavailable = true;
  }
  return payload;
}

/**
 * Encrypt a lead payload with the configured RSA public key (base64 SPKI).
 * Returns the encrypted envelope, or the plaintext payload when encryption is
 * not configured or unavailable.
 */
export async function encryptLeadPayload<T extends LeadPayload>(
  payload: T,
  publicKey?: string | null
): Promise<LeadPayload> {
  const encodedKey = (publicKey ?? "").trim();
  const subtle = globalThis.crypto?.subtle;
  if (!encodedKey || !subtle) {
    return fallback(payload, "missing public key or Web Crypto");
  }

  try {
    const rsaKey = await subtle.importKey(
      "spki",
      base64ToBytes(encodedKey),
      { name: "RSA-OAEP", hash: "SHA-256" },
      false,
      ["encrypt"]
    );
    const aesKey = await subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      true,
      ["encrypt"]
    );
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const plaintext = new TextEncoder().encode(JSON.stringify(payload));
    const ciphertext = await subtle.encrypt({ name: "AES-GCM", iv }, aesKey, plaintext);
    const rawAesKey = await subtle.exportKey("raw", aesKey);
    const wrappedKey = await subtle.encrypt({ name: "RSA-OAEP" }, rsaKey, rawAesKey);

    const envelope: EncryptedLeadEnvelope = {
      encrypted_lead: {
        v: 1,
        alg: ALGORITHM,
        key: bytesToBase64(new Uint8Array(wrappedKey)),
        iv: bytesToBase64(iv),
        data: bytesToBase64(new Uint8Array(ciphertext)),
      },
    };
    return envelope;
  } catch (error) {
    console.error("Lead encryption failed; sending plaintext.", error);
    return payload;
  }
}
