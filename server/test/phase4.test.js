import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../src/app.js";
import { createFingerprint } from "../src/utils/fingerprint.js";

const TEST_DB_URI = "mongodb://127.0.0.1:27017/fixdiary_test";
const JWT_SECRET = "fixdiary-node-test-secret";
const TEST_PASSWORD = "FixDiary-Test-Password-2026";
let server;
let baseUrl;

if (new URL(TEST_DB_URI).pathname !== "/fixdiary_test") {
  throw new Error("Tests must use the dedicated fixdiary_test database");
}

process.env.JWT_SECRET = JWT_SECRET;

async function api(path, { token, ...options } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });
  const body = response.status === 204 ? null : await response.json();
  return { response, body };
}

async function register(email) {
  const { response, body } = await api("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password: TEST_PASSWORD })
  });
  assert.equal(response.status, 201);
  return body;
}

async function createFix(token, title, errorMessage) {
  const { response, body } = await api("/api/fixes", {
    token,
    method: "POST",
    body: JSON.stringify({
      title,
      errorMessage,
      solution: `Solution for ${title}`,
      tags: [],
      deadEnds: []
    })
  });
  assert.equal(response.status, 201);
  return body.fix;
}

before(async () => {
  await mongoose.connect(TEST_DB_URI, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});

test("fingerprints ignore paths, line numbers, timestamps, ports, and IDs but preserve error type", () => {
  const first = createFingerprint(
    "TypeError: value missing at C:\\work\\src\\one.js:12:4 port: 3000 at 2026-12-17T09:00:00Z requestId=abc123"
  );
  const second = createFingerprint(
    "TypeError: value missing at D:\\build\\lib\\other.js:98:2 port: 8080 at 2025-01-02T18:35:10Z requestId=xyz987"
  );

  assert.equal(first, second);
  assert.match(first, /typeerror/);
  assert.notEqual(first, createFingerprint("RangeError: value missing"));
});

test("login returns a token whose subject is the registered user", async () => {
  const email = `login-${randomUUID()}@example.test`;
  const registered = await register(email);
  const { response, body } = await api("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password: TEST_PASSWORD })
  });

  assert.equal(response.status, 200);
  assert.equal(body.user.id, registered.user.id);
  assert.equal(jwt.verify(body.token, JWT_SECRET).sub, registered.user.id);
});

test("search ranks exact matches first, then shared words and net feedback", async () => {
  const account = await register(`ranking-${randomUUID()}@example.test`);
  const exact = await createFix(
    account.token,
    "Exact fingerprint case",
    "ReferenceError: alpha beta gamma at C:\\work\\src\\first.js:10:2"
  );
  const sharedWords = await createFix(
    account.token,
    "Shared words case",
    "TypeError: alpha beta gamma"
  );
  const workedFix = await createFix(
    account.token,
    "Feedback positive case",
    "TypeError: alpha beta"
  );
  const didntWorkFix = await createFix(
    account.token,
    "Feedback negative case",
    "SyntaxError: alpha beta"
  );

  await api(`/api/fixes/${workedFix._id}/feedback`, {
    token: account.token,
    method: "PUT",
    body: JSON.stringify({ value: "worked" })
  });
  await api(`/api/fixes/${didntWorkFix._id}/feedback`, {
    token: account.token,
    method: "PUT",
    body: JSON.stringify({ value: "didntWork" })
  });

  const query = encodeURIComponent(
    "ReferenceError: alpha beta gamma at D:\\other\\src\\different.js:88:6"
  );
  const { response, body } = await api(`/api/fixes/search?q=${query}`, {
    token: account.token
  });

  assert.equal(response.status, 200);
  const ids = body.fixes.map((fix) => fix._id);
  assert.equal(ids[0], exact._id);
  assert.equal(body.fixes[0].exactMatch, true);
  assert.equal(ids[1], sharedWords._id);
  assert.deepEqual(body.fixes.find((fix) => fix._id === sharedWords._id).matchingWords, [
    "alpha", "beta", "gamma"
  ]);
  assert.ok(ids.indexOf(workedFix._id) < ids.indexOf(didntWorkFix._id));
});

test("only the owner can edit or delete a fix", async () => {
  const owner = await register(`owner-${randomUUID()}@example.test`);
  const other = await register(`other-${randomUUID()}@example.test`);
  const fix = await createFix(owner.token, "Owner-only fix", "TypeError: private value missing");

  const forbiddenEdit = await api(`/api/fixes/${fix._id}`, {
    token: other.token,
    method: "PATCH",
    body: JSON.stringify({ title: "Changed by another user" })
  });
  const forbiddenDelete = await api(`/api/fixes/${fix._id}`, {
    token: other.token,
    method: "DELETE"
  });
  assert.equal(forbiddenEdit.response.status, 404);
  assert.equal(forbiddenDelete.response.status, 404);

  const allowedEdit = await api(`/api/fixes/${fix._id}`, {
    token: owner.token,
    method: "PATCH",
    body: JSON.stringify({ title: "Edited by owner" })
  });
  assert.equal(allowedEdit.response.status, 200);
  assert.equal(allowedEdit.body.fix.title, "Edited by owner");

  const allowedDelete = await api(`/api/fixes/${fix._id}`, {
    token: owner.token,
    method: "DELETE"
  });
  assert.equal(allowedDelete.response.status, 204);
});
