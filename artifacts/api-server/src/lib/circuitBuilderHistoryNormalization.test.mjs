import assert from "node:assert/strict";
import { test } from "node:test";
import { ListCircuitBuilderHistoryResponse } from "../../../../lib/api-zod/src/generated/api.ts";
import { normalizeCircuitBuilderHistorySavedState } from "./circuitBuilderHistoryNormalization.ts";

const brief = {
  goal: "",
  requirements: [],
  assumptions: [],
  openQuestions: [],
};

test("legacy conversation repair snapshots receive defaults before history response validation", () => {
  const legacySession = {
    id: "legacy-session",
    title: "Earlier circuit",
    createdAt: 1,
    updatedAt: 2,
    mode: "chat",
    saved: {
      brief,
      aiBrief: brief,
      messages: [{
        id: "message-1",
        role: "user",
        content: "Help me plan a circuit.",
        createdAt: 1,
      }],
      repair: {
        version: 1,
        composerDraft: "A saved unfinished thought",
      },
    },
    currentSpec: {
      title: "Example",
      elements: [],
    },
  };

  const normalized = {
    ...legacySession,
    saved: normalizeCircuitBuilderHistorySavedState(legacySession.saved),
  };
  const parsed = ListCircuitBuilderHistoryResponse.parse([normalized]);

  assert.equal(parsed[0].saved.repair.status, "idle");
  assert.deepEqual(parsed[0].saved.repair.repairDiagnostics, []);
  assert.equal(parsed[0].saved.repair.retryAttempt, 0);
  assert.equal(parsed[0].saved.repair.externalFixDraft, "");
  assert.equal(parsed[0].saved.repair.composerDraft, "A saved unfinished thought");
});

test("valid saved repair snapshots keep their existing recovery state", () => {
  const saved = {
    brief,
    aiBrief: brief,
    messages: [{
      id: "message-1",
      role: "user",
      content: "Keep my repair notes.",
      createdAt: 1,
    }],
    repair: {
      version: 1,
      status: "rejected",
      repairDiagnostics: [],
      retryAttempt: 2,
      externalFixDraft: "Pasted correction",
      composerDraft: "Continue this conversation",
    },
  };

  const normalized = normalizeCircuitBuilderHistorySavedState(saved);

  assert.deepEqual(normalized, saved);
});
