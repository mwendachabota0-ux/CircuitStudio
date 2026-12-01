export type GroqToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

export type GroqChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: GroqToolCall[];
  tool_call_id?: string;
  name?: string;
};

export type GroqToolChoice =
  | "auto"
  | {
      type: "function";
      function: { name: string };
    };

export type GroqToolResult = {
  name: string;
  arguments: unknown;
  result: unknown;
};

type GroqToolLoopOptions = {
  messages: GroqChatMessage[];
  tools: object[];
  complete: (
    messages: GroqChatMessage[],
    options: { tools: object[]; toolChoice: GroqToolChoice },
  ) => Promise<GroqChatMessage>;
  executeTool: (name: string, args: unknown) => unknown;
  maxRounds?: number;
  maxToolCalls?: number;
};

function stringifyToolResult(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return JSON.stringify({ ok: false, error: "Tool returned an unreadable result." });
  }
}

function isRecoverableToolValidationError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const message = error.message.toLowerCase();
  return (
    message.includes("tool call validation failed") ||
    message.includes("parameters for tool") ||
    message.includes("missing properties")
  );
}

export async function runGroqToolLoop({
  messages: initialMessages,
  tools,
  complete,
  executeTool,
  maxRounds = 10,
  maxToolCalls = 14,
}: GroqToolLoopOptions): Promise<{
  content: string;
  messages: GroqChatMessage[];
  toolResults: GroqToolResult[];
  rounds: number;
}> {
  const messages = [...initialMessages];
  const toolResults: GroqToolResult[] = [];
  let toolCallCount = 0;
  let toolValidationRepairCount = 0;

  for (let round = 1; round <= maxRounds; round += 1) {
    let assistant: GroqChatMessage;
    try {
      assistant = await complete(messages, { tools, toolChoice: "auto" });
    } catch (error) {
      if (
        toolValidationRepairCount >= 2 ||
        !isRecoverableToolValidationError(error)
      ) {
        throw error;
      }
      toolValidationRepairCount += 1;
      messages.push({
        role: "system",
        content:
          "Groq rejected the previous tool call as invalid. For materialize_circuit_topology, include both spec and topology as sibling fields. topology must contain nets and unconnectedPins, and every net pin must include elementId and pin. Return a corrected tool call or use search_circuit_examples and validate_circuit_spec instead.",
      });
      continue;
    }
    const calls = assistant.tool_calls ?? [];

    if (calls.length === 0) {
      const content = assistant.content?.trim();
      if (!content) {
        throw new Error("Groq returned neither a final answer nor a tool call.");
      }
      return { content, messages, toolResults, rounds: round };
    }

    if (assistant.role !== "assistant") {
      throw new Error("Groq returned tool calls on a non-assistant message.");
    }
    messages.push(assistant);

    for (const call of calls) {
      toolCallCount += 1;
      if (toolCallCount > maxToolCalls) {
        throw new Error(`Groq exceeded the ${maxToolCalls}-call circuit-tool limit.`);
      }

      let args: unknown;
      try {
        args = JSON.parse(call.function.arguments);
      } catch {
        args = null;
      }

      let result: unknown;
      if (args === null) {
        result = { ok: false, error: "Tool arguments must be valid JSON." };
      } else {
        try {
          result = executeTool(call.function.name, args);
        } catch (error) {
          result = {
            ok: false,
            error:
              error instanceof Error
                ? error.message.slice(0, 600)
                : "The local tool could not complete the request.",
          };
        }
      }

      toolResults.push({
        name: call.function.name,
        arguments: args,
        result,
      });
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        name: call.function.name,
        content: stringifyToolResult(result),
      });
    }
  }

  throw new Error(`Groq exceeded the ${maxRounds}-round circuit-tool limit.`);
}
