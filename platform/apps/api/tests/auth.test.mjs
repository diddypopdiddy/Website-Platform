import assert from "node:assert/strict";
import test from "node:test";

import { hashPassword, verifyPassword } from "../dist/auth/passwords.js";
import { generateSessionToken, hashSessionToken } from "../dist/auth/sessions.js";

test("password hashes verify for the correct password and reject wrong passwords", async () => {
  const hash = await hashPassword("strong-test-password");
  assert.ok(hash.startsWith("scrypt$"));
  assert.equal(await verifyPassword("strong-test-password", hash), true);
  assert.equal(await verifyPassword("wrong-password", hash), false);
});

test("session token hashing is deterministic per pepper", () => {
  const token = generateSessionToken();
  const pepperA = "pepper-a";
  const pepperB = "pepper-b";

  const hashA1 = hashSessionToken(token, pepperA);
  const hashA2 = hashSessionToken(token, pepperA);
  const hashB = hashSessionToken(token, pepperB);

  assert.equal(hashA1, hashA2);
  assert.notEqual(hashA1, hashB);
  assert.equal(typeof hashA1, "string");
  assert.equal(hashA1.length > 10, true);
});
