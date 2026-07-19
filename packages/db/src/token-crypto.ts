import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const algorithm = "aes-256-gcm";
const keyLengthBytes = 32;

export interface ConnectorTokenEnvelope {
  algorithm: typeof algorithm;
  authTag: string;
  ciphertext: string;
  iv: string;
  keyId: string;
}

export interface ConnectorTokenCryptoOptions {
  aad?: string;
  key: Buffer;
  keyId?: string;
}

export function decodeConnectorTokenKey(value: string | undefined): Buffer {
  if (!value || value.trim().length === 0) {
    throw new Error("CONNECTOR_TOKEN_ENCRYPTION_KEY is required for encrypted connector tokens.");
  }

  const trimmed = value.trim();
  const candidateKeys = [
    Buffer.from(trimmed, "base64"),
    /^[0-9a-f]+$/i.test(trimmed) ? Buffer.from(trimmed, "hex") : Buffer.alloc(0),
    Buffer.from(trimmed, "utf8"),
  ];
  const key = candidateKeys.find((candidate) => candidate.length === keyLengthBytes);

  if (!key) {
    throw new Error("CONNECTOR_TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes.");
  }

  return key;
}

export function encryptConnectorToken(
  plaintext: string,
  options: ConnectorTokenCryptoOptions,
): ConnectorTokenEnvelope {
  const iv = randomBytes(12);
  const cipher = createCipheriv(algorithm, options.key, iv);

  if (options.aad) {
    cipher.setAAD(Buffer.from(options.aad, "utf8"));
  }

  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);

  return {
    algorithm,
    authTag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    keyId: options.keyId ?? "local",
  };
}

export function decryptConnectorToken(
  envelope: ConnectorTokenEnvelope,
  options: ConnectorTokenCryptoOptions,
): string {
  if (envelope.algorithm !== algorithm) {
    throw new Error(`Unsupported connector token encryption algorithm: ${envelope.algorithm}.`);
  }

  const decipher = createDecipheriv(algorithm, options.key, Buffer.from(envelope.iv, "base64"));

  if (options.aad) {
    decipher.setAAD(Buffer.from(options.aad, "utf8"));
  }

  decipher.setAuthTag(Buffer.from(envelope.authTag, "base64"));

  return Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
