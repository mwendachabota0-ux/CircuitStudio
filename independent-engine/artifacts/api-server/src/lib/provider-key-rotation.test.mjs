import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isShortWindowRateLimit,
  runWithRotatingKeys,
} from "./provider-key-rotation.ts";

test("recognizes shared request- and token-per-minute limits", () => {
  assert.equal(isShortWindowRateLimit("Limit reached on tokens per minute (TPM)"), true);
  assert.equal(isShortWindowRateLimit("Requests per minute limit exceeded"), true);
  assert.equal(isShortWindowRateLimit("Daily token quota exhausted"), false);
  assert.equal(isShortWindowRateLimit("Invalid API key"), false);
});

test("tries each key in rotation and returns when one succeeds", async () => {
  const attempted = [];
  const retryAttempts = [];
  let cursor;

  const result = await runWithRotatingKeys(
    ["key-a", "key-b", "key-c"],
    0,
    async (key) => {
      attempted.push(key);
      if (key !== "key-c") {
        throw new Error("rate limited");
      }
      return "ok";
    },
    () => true,
    (nextAttempt) => retryAttempts.push(nextAttempt),
    (nextIndex) => {
      cursor = nextIndex;
    },
  );

  assert.equal(result, "ok");
  assert.deepEqual(attempted, ["key-a", "key-b", "key-c"]);
  assert.deepEqual(retryAttempts, [2, 3]);
  assert.equal(cursor, 0);
});

test("throws the last failure after exhausting every key", async () => {
  const attempted = [];
  let cursor;

  await assert.rejects(
    runWithRotatingKeys(
      ["key-a", "key-b", "key-c"],
      1,
      async (key) => {
        attempted.push(key);
        throw new Error(`${key} rate limited`);
      },
      () => true,
      () => {},
      (nextIndex) => {
        cursor = nextIndex;
      },
    ),
    /key-a rate limited/,
  );

  assert.deepEqual(attempted, ["key-b", "key-c", "key-a"]);
  assert.equal(cursor, 2);
});

test("does not rotate for non-retryable failures", async () => {
  const attempted = [];
  const invalidCall = new Error("invalid response");

  await assert.rejects(
    runWithRotatingKeys(
      ["key-a", "key-b"],
      0,
      async (key) => {
        attempted.push(key);
        throw invalidCall;
      },
      () => false,
      () => {},
      () => {},
    ),
    (error) => error === invalidCall,
  );

  assert.deepEqual(attempted, ["key-a"]);
});
