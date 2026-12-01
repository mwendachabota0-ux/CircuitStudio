import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import type { CircuitBuilderReviewInsightCandidate } from "./circuitBuilderMemory";

const REVIEW_LEARNING_TOKEN_TTL_MS = 30 * 60 * 1000;

export type CircuitBuilderProposalReviewLearningPayload = {
  subject: string;
  eventId: string;
  expiresAt: number;
  privateNote: string | null;
  sharedInsights: CircuitBuilderReviewInsightCandidate[];
  visionReviewFingerprint?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isInsight(value: unknown): value is CircuitBuilderReviewInsightCandidate {
  if (!isRecord(value)) return false;
  return (
    (value.kind === "commendation" || value.kind === "lesson") &&
    typeof value.content === "string" &&
    value.content.length >= 20 &&
    value.content.length <= 220
  );
}

function signature(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }
  if (isRecord(value)) {
    const entries = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function createCircuitBuilderVisionReviewFingerprint(options: {
  originalGoal: string;
  spec: unknown;
  review: unknown;
}): string {
  return createHash("sha256")
    .update(stableJson({
      originalGoal: options.originalGoal,
      spec: options.spec,
      review: options.review,
    }))
    .digest("hex");
}

function userSubject(userId: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`proposal-review-user:${userId}`)
    .digest("base64url");
}

export function createCircuitBuilderProposalReviewLearningToken(options: {
  secret: string | undefined;
  userId: string;
  privateNote: string | null;
  sharedInsights: CircuitBuilderReviewInsightCandidate[];
  now?: number;
  eventId?: string;
  visionReviewFingerprint?: string;
  expiresInMs?: number;
}): string | null {
  const secret = options.secret?.trim();
  if (!secret || secret.length < 32 || !options.userId.trim()) return null;
  if (
    options.visionReviewFingerprint !== undefined &&
    !/^[a-f0-9]{64}$/.test(options.visionReviewFingerprint)
  ) return null;

  const payload: CircuitBuilderProposalReviewLearningPayload = {
    subject: userSubject(options.userId, secret),
    eventId: options.eventId ?? randomUUID(),
    expiresAt: (options.now ?? Date.now()) +
      (options.expiresInMs ?? REVIEW_LEARNING_TOKEN_TTL_MS),
    privateNote: options.privateNote?.slice(0, 300) || null,
    sharedInsights: options.sharedInsights.filter(isInsight).slice(0, 2),
    ...(options.visionReviewFingerprint
      ? { visionReviewFingerprint: options.visionReviewFingerprint }
      : {}),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encodedPayload}.${signature(encodedPayload, secret)}`;
}

export function verifyCircuitBuilderProposalReviewLearningToken(
  token: string,
  secret: string | undefined,
  userId: string,
  now = Date.now(),
): CircuitBuilderProposalReviewLearningPayload | null {
  const signingSecret = secret?.trim();
  if (!signingSecret || signingSecret.length < 32 || !userId) return null;
  const [encodedPayload, suppliedSignature, extra] = token.split(".");
  if (!encodedPayload || !suppliedSignature || extra !== undefined) return null;

  const expectedSignature = signature(encodedPayload, signingSecret);
  const expectedBytes = Buffer.from(expectedSignature);
  const suppliedBytes = Buffer.from(suppliedSignature);
  if (
    expectedBytes.length !== suppliedBytes.length ||
    !timingSafeEqual(expectedBytes, suppliedBytes)
  ) return null;

  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
    if (
      !isRecord(decoded) ||
      decoded.subject !== userSubject(userId, signingSecret) ||
      typeof decoded.eventId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(decoded.eventId) ||
      typeof decoded.expiresAt !== "number" ||
      !Number.isFinite(decoded.expiresAt) ||
      decoded.expiresAt <= now ||
      (decoded.privateNote !== null &&
        (typeof decoded.privateNote !== "string" || decoded.privateNote.length > 300)) ||
      !Array.isArray(decoded.sharedInsights) ||
      decoded.sharedInsights.length > 2 ||
      !decoded.sharedInsights.every(isInsight) ||
      (decoded.visionReviewFingerprint !== undefined &&
        (typeof decoded.visionReviewFingerprint !== "string" ||
          !/^[a-f0-9]{64}$/.test(decoded.visionReviewFingerprint)))
    ) return null;

    return {
      subject: decoded.subject as string,
      eventId: decoded.eventId,
      expiresAt: decoded.expiresAt,
      privateNote: decoded.privateNote as string | null,
      sharedInsights: decoded.sharedInsights,
      ...(typeof decoded.visionReviewFingerprint === "string"
        ? { visionReviewFingerprint: decoded.visionReviewFingerprint }
        : {}),
    };
  } catch {
    return null;
  }
}
