import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeConnectorTokenKey,
  decryptConnectorToken,
  encryptConnectorToken,
} from "./token-crypto.js";

const key = decodeConnectorTokenKey("MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=");

test("encryptConnectorToken stores decryptable ciphertext without plaintext", () => {
  const envelope = encryptConnectorToken("refresh-token-secret", {
    aad: "connector:refresh",
    key,
    keyId: "test-key",
  });

  assert.equal(envelope.algorithm, "aes-256-gcm");
  assert.equal(envelope.keyId, "test-key");
  assert.notEqual(envelope.ciphertext, "refresh-token-secret");
  assert.equal(envelope.ciphertext.includes("refresh-token-secret"), false);
  assert.equal(
    decryptConnectorToken(envelope, {
      aad: "connector:refresh",
      key,
    }),
    "refresh-token-secret",
  );
});

test("decodeConnectorTokenKey rejects keys that are not 32 bytes", () => {
  assert.throws(() => decodeConnectorTokenKey("too-short"), /32 bytes/);
});
