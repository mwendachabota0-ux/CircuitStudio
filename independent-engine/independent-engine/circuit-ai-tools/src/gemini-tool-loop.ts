import type { CircuitToolSchema } from "./circuit-drawing-tools";

export type GeminiFunctionCall = {
  name: string;
  args?: unknown;
};

export type GeminiPart = {
  text?: string;
  functionCall?: GeminiFunctionCall;
  functionResponse?: {
    name: string;
    response: unknown;
  };
};

export type GeminiContent = {
  role: "user" | "model";
  parts: GeminiPart[];
};

export type GeminiFunctionDeclaration = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export type GeminiToolResult = {
  name: string;
  arguments: unknown;
  result: unknown;
};

export class GeminiCircuitToolLimitError extends Error {
  readonly limitKind: "rounds" | "calls";
  readonly limit: number;

  constructor(
    limitKind: "rounds" | "calls",
    limit: number,
  ) {
    const limitLabel =
      limitKind === "rounds" ? `${limit}-round` : `${limit}-call`;
    super(`Gemini exceeded the ${limitLabel} circuit-tool limit.`);
    this.limitKind = limitKind;
    this.limit = limit;
    this.name = "GeminiCircuitToolLimitError";
  }
}

export type GeminiToolCallOptions = {
  tools: GeminiFunctionDeclaration[];
  functionCallingMode: "AUTO" | "ANY";
  allowedFunctionNames?: string[];
  maxOutputTokens?: number;
  timeoutMs?: number;
};

type GeminiToolLoopOptions = {
  contents: GeminiContent[];
  tools: GeminiFunctionDeclaration[];
  complete: (
    contents: GeminiContent[],
    options: GeminiToolCallOptions,
  ) => Promise<{ parts: GeminiPart[] }>;
  executeTool: (name: string, args: unknown) => unknown;
  maxRounds?: number;
  maxToolCalls?: number;
};

const GEMINI_PROVIDER_MANAGED_CONSTRAINTS = new Set([
  "additionalProperties",
  "enum",
  "maxItems",
  "minItems",
  "maxLength",
  "minLength",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function convertSchemaTypes(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(convertSchemaTypes);
  }
  if (!isRecord(value)) {
    return value;
  }

  return convertSchemaObject(value);
}

function convertSchemaObject(
  value: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !GEMINI_PROVIDER_MANAGED_CONSTRAINTS.has(key))
      .map(([key, child]) => [
        key,
        key === "type" && typeof child === "string"
          ? child.toUpperCase()
          : convertSchemaTypes(child),
      ]),
  );
}

export function toGeminiFunctionDeclarations(
  tools: CircuitToolSchema[],
): GeminiFunctionDeclaration[] {
  return tools.map(({ function: declaration }) => ({
    name: declaration.name,
    description: declaration.description,
    parameters: convertSchemaObject(declaration.parameters),
  }));
}

export async function runGeminiToolLoop({
  contents: initialContents,
  tools,
  complete,
  executeTool,
  maxRounds = 24,
  maxToolCalls = 48,
}: GeminiToolLoopOptions): Promise<{
  content: string;
  contents: GeminiContent[];
  toolResults: GeminiToolResult[];
  rounds: number;
}> {
  const contents = [...initialContents];
  const toolResults: GeminiToolResult[] = [];
  let toolCallCount = 0;
  let emptyResponseRetries = 0;

  for (let round = 1; round <= maxRounds; round += 1) {
    const assistant = await complete(contents, {
      tools,
      functionCallingMode: round === 1 ? "ANY" : "AUTO",
    });
    const calls = assistant.parts.flatMap((part) =>
      part.functionCall ? [part.functionCall] : [],
    );

    if (calls.length === 0) {
      const content = assistant.parts
        .map((part) => part.text ?? "")
        .join("")
        .trim();
      if (!content) {
        if (emptyResponseRetries < 1) {
          emptyResponseRetries += 1;
          contents.push({
            role: "user",
            parts: [
              {
                text: "Your previous response contained no text or function call. Continue by calling an available CircuitDraw function or provide the final answer.",
              },
            ],
          });
          continue;
        }
        throw new Error("Gemini returned neither a final answer nor a tool call.");
      }
      return { content, contents, toolResults, rounds: round };
    }

    contents.push({ role: "model", parts: assistant.parts });
    const responses: GeminiPart[] = [];

    for (const call of calls) {
      toolCallCount += 1;
      if (toolCallCount > maxToolCalls) {
        throw new GeminiCircuitToolLimitError("calls", maxToolCalls);
      }

      let result: unknown;
      try {
        result = executeTool(call.name, call.args ?? {});
      } catch (error) {
        result = {
          ok: false,
          error:
            error instanceof Error
              ? error.message.slice(0, 600)
              : "The local tool could not complete the request.",
        };
      }

      toolResults.push({
        name: call.name,
        arguments: call.args,
        result,
      });
      responses.push({
        functionResponse: {
          name: call.name,
          response: result,
        },
      });
    }

    contents.push({ role: "user", parts: responses });
  }

  throw new GeminiCircuitToolLimitError("rounds", maxRounds);
}
