const GROQ_MODEL = "openai/gpt-oss-20b";
const GROQ_CHAT_COMPLETIONS_URL =
  "https://api.groq.com/openai/v1/chat/completions";
const MAX_GROQ_ATTEMPTS = 3;
const GROQ_REQUEST_TIMEOUT_MS = 45_000;

export const CIRCUIT_BUILD_BREAKDOWN_THRESHOLD_CHARS = 4_000;

export type CircuitBuildRequirement = {
  id: string;
  text: string;
};

export type CircuitBuildBreakdownStep = {
  title: string;
  task: string;
  requirementIds: string[];
};

export type CircuitBuildBreakdown = {
  summary: string;
  requirements: CircuitBuildRequirement[];
  steps: CircuitBuildBreakdownStep[];
};

export type CircuitBuildDescriptionParts = {
  planningText: string;
  currentSpecText?: string;
};

export type CircuitBuildWorkloadAssessment = {
  shouldStage: boolean;
  score: number;
  requestCharacters: number;
  requirementSignals: number;
  subsystemCount: number;
  constraintSignals: number;
  dependencySignals: number;
  currentSpecElements: number;
  reasons: string[];
};

export class CircuitBuildBreakdownUnavailableError extends Error {
  constructor() {
    super("The long circuit request could not be organized.");
    this.name = "CircuitBuildBreakdownUnavailableError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function splitCircuitBuildDescription(
  description: string,
): CircuitBuildDescriptionParts {
  const currentSpecMarker = "\n\nCurrent CircuitSpec to edit:\n";
  const currentSpecIndex = description.lastIndexOf(currentSpecMarker);
  if (currentSpecIndex < 0) {
    return { planningText: description.trim() };
  }

  const planningText = description.slice(0, currentSpecIndex).trim();
  const currentSpecText = description
    .slice(currentSpecIndex + currentSpecMarker.length)
    .trim();
  return {
    planningText,
    ...(currentSpecText ? { currentSpecText } : {}),
  };
}

export function shouldBreakDownCircuitRequest(description: string): boolean {
  return assessCircuitBuildWorkload(description).shouldStage;
}

export function assessCircuitBuildWorkload(
  description: string,
): CircuitBuildWorkloadAssessment {
  const { planningText, currentSpecText } =
    splitCircuitBuildDescription(description);
  const normalizedText = planningText.toLowerCase();
  const listItemCount = planningText
    .split(/\r?\n/)
    .filter((line) => /^\s*(?:[-*]|\d+[.)])\s+/.test(line)).length;
  const sentenceCount = planningText
    .split(/[.!?;]+/)
    .filter((sentence) => sentence.trim().length >= 24).length;
  const requirementSignals = Math.max(listItemCount, sentenceCount);
  const subsystemPatterns = [
    /\b(?:power|supply|battery|regulat(?:e|or|ion)|charger)\b/,
    /\b(?:sensor|sensing|measure|detect|input)\b/,
    /\b(?:control|controller|microcontroller|logic|timer|oscillator|feedback)\b/,
    /\b(?:motor|relay|speaker|lamp|led|load|driver|actuator)\b/,
    /\b(?:protect|protection|fuse|overcurrent|overvoltage|isolation)\b/,
    /\b(?:wireless|bluetooth|wi-?fi|serial|i2c|spi|communication|display)\b/,
  ];
  const subsystemCount = subsystemPatterns.filter((pattern) =>
    pattern.test(normalizedText)
  ).length;
  const constraintSignals = (
    normalizedText.match(
      /\b(?:must|only|without|unless|separate|isolated|preserve|exact|independent|exclude|avoid|do not|never)\b/g,
    ) ?? []
  ).length;
  const dependencySignals = (
    normalizedText.match(
      /\b(?:before|after|when|while|until|depends on|only if|only when|so that|in sequence)\b/g,
    ) ?? []
  ).length;
  let currentSpecElements = 0;
  if (currentSpecText) {
    try {
      const parsed = JSON.parse(currentSpecText) as unknown;
      if (
        isRecord(parsed) &&
        Array.isArray(parsed.elements)
      ) currentSpecElements = parsed.elements.length;
    } catch {
      currentSpecElements = 0;
    }
  }

  let score = 0;
  const reasons: string[] = [];
  const addSignal = (condition: boolean, points: number, reason: string) => {
    if (!condition) return;
    score += points;
    reasons.push(reason);
  };
  addSignal(
    planningText.length >= CIRCUIT_BUILD_BREAKDOWN_THRESHOLD_CHARS,
    3,
    "long_request",
  );
  addSignal(requirementSignals >= 6, 2, "many_requirements");
  addSignal(requirementSignals >= 3 && requirementSignals < 6, 1, "several_requirements");
  addSignal(subsystemCount >= 4, 2, "many_subsystems");
  addSignal(subsystemCount >= 3 && subsystemCount < 4, 1, "multiple_subsystems");
  addSignal(constraintSignals >= 5, 2, "many_constraints");
  addSignal(constraintSignals >= 3 && constraintSignals < 5, 1, "several_constraints");
  addSignal(dependencySignals >= 3, 2, "many_dependencies");
  addSignal(dependencySignals >= 1 && dependencySignals < 3, 1, "dependent_requirements");
  addSignal(currentSpecElements >= 24, 2, "large_existing_circuit");
  addSignal(
    currentSpecElements >= 12 && currentSpecElements < 24,
    1,
    "established_existing_circuit",
  );

  return {
    shouldStage:
      planningText.length >= CIRCUIT_BUILD_BREAKDOWN_THRESHOLD_CHARS ||
      score >= 4,
    score,
    requestCharacters: planningText.length,
    requirementSignals,
    subsystemCount,
    constraintSignals,
    dependencySignals,
    currentSpecElements,
    reasons,
  };
}

function parseResponseText(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return JSON.parse(fenced?.[1] ?? trimmed) as unknown;
}

export function parseCircuitBuildBreakdown(
  value: unknown,
): CircuitBuildBreakdown {
  if (!isRecord(value)) {
    throw new Error("The Groq plan must be an object.");
  }

  const summary = value.summary;
  const requirementsValue = value.requirements;
  const stepsValue = value.steps;
  if (
    typeof summary !== "string" ||
    summary.trim().length === 0 ||
    summary.length > 2_000 ||
    !Array.isArray(requirementsValue) ||
    requirementsValue.length === 0 ||
    requirementsValue.length > 24 ||
    !Array.isArray(stepsValue) ||
    stepsValue.length === 0 ||
    stepsValue.length > 40
  ) {
    throw new Error("The Groq plan is incomplete or too large.");
  }

  const requirements: CircuitBuildRequirement[] = [];
  const requirementIds = new Set<string>();
  for (const entry of requirementsValue) {
    if (
      !isRecord(entry) ||
      typeof entry.id !== "string" ||
      !/^R[1-9]\d*$/.test(entry.id) ||
      requirementIds.has(entry.id) ||
      typeof entry.text !== "string" ||
      entry.text.trim().length === 0 ||
      entry.text.length > 700
    ) {
      throw new Error("The Groq plan contains an invalid requirement.");
    }
    requirementIds.add(entry.id);
    requirements.push({ id: entry.id, text: entry.text.trim() });
  }

  const steps: CircuitBuildBreakdownStep[] = [];
  const coveredRequirementIds = new Set<string>();
  for (const entry of stepsValue) {
    if (
      !isRecord(entry) ||
      typeof entry.title !== "string" ||
      entry.title.trim().length === 0 ||
      entry.title.length > 120 ||
      typeof entry.task !== "string" ||
      entry.task.trim().length === 0 ||
      entry.task.length > 1_200 ||
      !Array.isArray(entry.requirementIds) ||
      entry.requirementIds.length === 0 ||
      entry.requirementIds.length > requirements.length
    ) {
      throw new Error("The Groq plan contains an invalid build step.");
    }

    const stepRequirementIds: string[] = [];
    for (const id of entry.requirementIds) {
      if (typeof id !== "string" || !requirementIds.has(id)) {
        throw new Error("A Groq build step refers to an unknown requirement.");
      }
      coveredRequirementIds.add(id);
      stepRequirementIds.push(id);
    }
    steps.push({
      title: entry.title.trim(),
      task: entry.task.trim(),
      requirementIds: [...new Set(stepRequirementIds)],
    });
  }

  if (coveredRequirementIds.size !== requirementIds.size) {
    throw new Error("The Groq plan left one or more requirements unassigned.");
  }

  return { summary: summary.trim(), requirements, steps };
}

export function buildCircuitBuildStepPrompt(
  plan: CircuitBuildBreakdown,
  stepIndex: number,
  currentSpecText?: string,
  phaseContextText?: string,
): string {
  const step = plan.steps[stepIndex];
  if (!step) {
    throw new Error("The requested circuit-build step does not exist.");
  }

  const isFinalStep = stepIndex === plan.steps.length - 1;
  const requirements = plan.requirements
    .filter(({ id }) => isFinalStep || step.requirementIds.includes(id))
    .map(({ id, text }) => `- ${id}: ${text}`)
    .join("\n");
  const steps = plan.steps
    .map(({ title }, index) => `${index + 1}. ${title}`)
    .join("\n");

  return [
    "This is one ordered phase of a single approved circuit build. The plan is a condensed reading of the user's request, not permission to invent or relax requirements.",
    `Overall request:\n${plan.summary}`,
    `${isFinalStep ? "All user requirements to verify" : "Requirements for this phase"}:\n${requirements}`,
    `Ordered phases:\n${steps}`,
    `Current phase: ${stepIndex + 1} of ${plan.steps.length} — ${step.title}`,
    `Phase instructions:\n${step.task}`,
    phaseContextText?.trim()
      ? `Verified design reference context (guidance only; not additional requirements):\n${phaseContextText.trim()}`
      : "",
    currentSpecText
      ? `Current complete CircuitSpec to extend. Preserve unrelated parts, component identities, values, symbol sources, and connections:\n${currentSpecText}`
      : "No existing CircuitSpec was supplied. Create the first complete working draft for this phase.",
    isFinalStep
      ? "This is the final phase. Recheck the complete resulting design against every listed user requirement and the complete intended topology. Use CircuitDraw validation before returning it."
      : "This phase must leave a complete renderable draft. Later phases will extend this exact CircuitSpec; do not implement their requirements early.",
    "If any listed requirement is unclear or the phases conflict, stop and ask one focused question instead of guessing. Do not claim electrical simulation or safety verification.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function getConfiguredGroqKeys(): Array<{ keyNumber: number; apiKey: string }> {
  const names = [
    "GROQ_API_KEY",
    ...Array.from({ length: 10 }, (_, index) => `GROQ_API_KEY_${index + 1}`),
  ];
  const seen = new Set<string>();
  const keys: Array<{ keyNumber: number; apiKey: string }> = [];
  for (const name of names) {
    const apiKey = process.env[name]?.trim();
    if (!apiKey || seen.has(apiKey)) continue;
    seen.add(apiKey);
    const suffix = name.match(/_(\d+)$/)?.[1];
    keys.push({ keyNumber: suffix ? Number(suffix) : 0, apiKey });
  }
  return keys;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function retryDelay(response: Response, attempt: number): number {
  const retryAfter = Number(response.headers.get("retry-after"));
  const requestedDelay = Number.isFinite(retryAfter) && retryAfter > 0
    ? retryAfter * 1_000
    : 200 * 2 ** attempt;
  return Math.min(3_000, Math.max(200, requestedDelay));
}

export async function createCircuitBuildBreakdown(
  description: string,
  signal?: AbortSignal,
): Promise<{ plan: CircuitBuildBreakdown; plannerKeyNumber: number }> {
  const { planningText } = splitCircuitBuildDescription(description);
  const keys = getConfiguredGroqKeys();
  if (keys.length === 0) {
    throw new CircuitBuildBreakdownUnavailableError();
  }

  const attempts = Math.min(MAX_GROQ_ATTEMPTS, keys.length);
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    signal?.throwIfAborted();
    const key = keys[attempt];
    let response: Response;
    try {
      response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          messages: [
            {
              role: "system",
              content: [
                "You are a planning helper for a circuit-building assistant.",
                "Turn a complex circuit request into a faithful, dependency-ordered plan for another model to execute in stages.",
                "Do not design the circuit, choose unspecified values, change constraints, infer ratings, or decide electrical safety.",
                "Extract every explicit requirement while preserving component and pin names, values, units, quantities, connections, exclusions, and requested output exactly. Group related constraints into concise, independently checkable requirements instead of making one ID for every incidental phrase. Assign stable IDs R1, R2, and so on.",
                "When the request includes labelled conversation history or carry-over context, use it to resolve references but do not promote background notes into new requirements unless the user explicitly asked for them.",
                "Assess workload by distinct subsystems, component groups, connection groups, dependencies, and validation effort. Choose only enough meaningful phases to keep the work doable: estimate tool work, keep each phase likely to fit within 10 Gemini tool rounds, and keep the full plan within 40 rounds and 48 tool calls. These are operational budgets, not a target phase count. Split major features that would exceed a stage budget; do not split trivial details or add filler phases.",
                "Make phases cumulative over one evolving complete draft, with each phase covering one coherent subsystem or closely related group of parts and connections. Include dependencies before use, assign every requirement ID to each relevant phase, and put a full-circuit check against every requirement in the final phase. Give each phase a concrete implementation target and completion check.",
                "If a critical detail is missing, preserve it as an explicit unresolved requirement; do not fill it with a guess.",
                'Return only one JSON object: {"summary":"...","requirements":[{"id":"R1","text":"..."}],"steps":[{"title":"...","task":"...","requirementIds":["R1"]}]}.',
              ].join(" "),
            },
            {
              role: "user",
              content: `Organize this request without dropping any details:\n\n${planningText}`,
            },
          ],
          temperature: 0.1,
          max_completion_tokens: 6_144,
          reasoning_effort: "medium",
          reasoning_format: "hidden",
          response_format: { type: "json_object" },
        }),
        signal: AbortSignal.any([
          ...(signal ? [signal] : []),
          AbortSignal.timeout(GROQ_REQUEST_TIMEOUT_MS),
        ]),
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      if (attempt + 1 < attempts) {
        await delay(200 * 2 ** attempt);
        continue;
      }
      break;
    }

    if (!response.ok) {
      const canRetry = response.status === 401 ||
        response.status === 403 ||
        response.status === 408 ||
        response.status === 425 ||
        response.status === 429 ||
        response.status >= 500;
      if (canRetry && attempt + 1 < attempts) {
        await delay(retryDelay(response, attempt));
        continue;
      }
      break;
    }

    try {
      const payload: unknown = await response.json();
      if (!isRecord(payload) || !Array.isArray(payload.choices)) {
        throw new Error("Groq returned an invalid response.");
      }
      const firstChoice = payload.choices[0];
      const message = isRecord(firstChoice) && isRecord(firstChoice.message)
        ? firstChoice.message
        : undefined;
      if (typeof message?.content !== "string") {
        throw new Error("Groq returned no plan.");
      }
      const plan = parseCircuitBuildBreakdown(
        parseResponseText(message.content),
      );
      return { plan, plannerKeyNumber: key.keyNumber };
    } catch {
      if (attempt + 1 < attempts) {
        await delay(200 * 2 ** attempt);
        continue;
      }
    }
  }

  throw new CircuitBuildBreakdownUnavailableError();
}
