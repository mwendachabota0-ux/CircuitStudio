import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { getAuth } from "@clerk/express";
import type { RequestHandler } from "express";

export type CircuitAiKeyActivity = {
  requestId: string;
  status: "running" | "completed" | "failed";
  currentKeyNumber: number | null;
  attemptedKeyNumbers: number[];
  usedKeyNumbers: number[];
  failedKeyNumbers: number[];
  startedAt: string;
  updatedAt: string;
};

type RequestContext = {
  userId: string;
  activity?: CircuitAiKeyActivity;
};

const MAX_RECENT_ACTIVITIES = 5;
const MAX_ACTIVITY_AGE_MS = 5 * 60 * 1000;
const MAX_KEY_EVENTS = 24;
const requestContext = new AsyncLocalStorage<RequestContext>();
const activitiesByUser = new Map<string, CircuitAiKeyActivity[]>();

function pruneActivities(userId: string, now = Date.now()): CircuitAiKeyActivity[] {
  const recent = (activitiesByUser.get(userId) ?? [])
    .filter((activity) => now - Date.parse(activity.updatedAt) <= MAX_ACTIVITY_AGE_MS)
    .slice(-MAX_RECENT_ACTIVITIES);
  if (recent.length) {
    activitiesByUser.set(userId, recent);
  } else {
    activitiesByUser.delete(userId);
  }
  return recent;
}

function getOrCreateActivity(context: RequestContext): CircuitAiKeyActivity {
  const now = new Date().toISOString();
  if (!context.activity) {
    context.activity = {
      requestId: randomUUID(),
      status: "running",
      currentKeyNumber: null,
      attemptedKeyNumbers: [],
      usedKeyNumbers: [],
      failedKeyNumbers: [],
      startedAt: now,
      updatedAt: now,
    };
  }

  const activities = pruneActivities(context.userId);
  if (!activities.some((item) => item.requestId === context.activity!.requestId)) {
    activities.push(context.activity);
    activitiesByUser.set(
      context.userId,
      activities.slice(-MAX_RECENT_ACTIVITIES),
    );
  }
  context.activity.updatedAt = now;
  return context.activity;
}

function appendKeyNumber(values: number[], keyNumber: number): void {
  values.push(keyNumber);
  if (values.length > MAX_KEY_EVENTS) values.splice(0, values.length - MAX_KEY_EVENTS);
}

export function recordCircuitAiKeyAttempt(keyNumber: number): void {
  const context = requestContext.getStore();
  if (!context) return;
  const activity = getOrCreateActivity(context);
  activity.status = "running";
  activity.currentKeyNumber = keyNumber;
  appendKeyNumber(activity.attemptedKeyNumbers, keyNumber);
}

export function recordCircuitAiKeyUsed(keyNumber: number): void {
  const context = requestContext.getStore();
  if (!context) return;
  const activity = getOrCreateActivity(context);
  activity.currentKeyNumber = null;
  appendKeyNumber(activity.usedKeyNumbers, keyNumber);
}

export function recordCircuitAiKeyFailure(keyNumber: number): void {
  const context = requestContext.getStore();
  if (!context) return;
  const activity = getOrCreateActivity(context);
  activity.currentKeyNumber = null;
  appendKeyNumber(activity.failedKeyNumbers, keyNumber);
}

export function runWithCircuitAiKeyUsage<T>(
  userId: string,
  operation: () => T,
): T {
  return requestContext.run({ userId }, operation);
}

export function getRecentCircuitAiKeyActivity(
  userId: string,
): CircuitAiKeyActivity[] {
  return pruneActivities(userId)
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((activity) => ({
      ...activity,
      attemptedKeyNumbers: [...activity.attemptedKeyNumbers],
      usedKeyNumbers: [...activity.usedKeyNumbers],
      failedKeyNumbers: [...activity.failedKeyNumbers],
    }));
}

export const trackCircuitAiKeyUsage: RequestHandler = (req, res, next) => {
  const userId = getAuth(req).userId;
  if (!userId) {
    next();
    return;
  }

  const context: RequestContext = { userId };
  let responseFinished = false;
  const finish = (statusCode: number) => {
    if (!context.activity) return;
    const activity = getOrCreateActivity(context);
    activity.status = statusCode >= 400 ? "failed" : "completed";
    activity.currentKeyNumber = null;
    activity.updatedAt = new Date().toISOString();
  };

  res.once("finish", () => {
    responseFinished = true;
    finish(res.statusCode);
  });
  res.once("close", () => {
    if (!responseFinished) finish(499);
  });

  requestContext.run(context, () => next());
};
