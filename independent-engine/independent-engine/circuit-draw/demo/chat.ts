import type {
  ChatMessage,
  ChatProvider,
  ChatReply,
} from "../../../lib/api-zod/src/generated/types";
import {
  findCircuitSpecInReply,
  parseCircuitSpecBlock,
  type CircuitSpec,
} from "./circuit-spec";

type CircuitApplyResult =
  | "drawn"
  | "editor-has-unsaved-changes"
  | "not-drawn";

type ChatEntry = ChatMessage & {
  contextCheck?: string;
  clarifyingQuestion?: string;
};

type ChatSetup = {
  showChatbotsButton: HTMLButtonElement;
  drawingScreen: HTMLElement;
  chatbotsScreen: HTMLElement;
  onCircuitSpec: (
    spec: CircuitSpec,
    explicitApply: boolean,
  ) => CircuitApplyResult;
};

type SavedChatState = {
  histories: Record<ChatProvider, ChatEntry[]>;
  summaries: Record<ChatProvider, string>;
  lastProvider: ChatProvider | null;
  hasInvalidData: boolean;
};

const CHAT_STORAGE_KEY = "circuitstudio-chat-history-v1";
const MAX_CONVERSATION_SUMMARY_LENGTH = 2_200;
const MAX_CHAT_MESSAGE_LENGTH = 250_000;
const RECENT_CONTEXT_MESSAGE_COUNT = 8;

const histories: Record<ChatProvider, ChatEntry[]> = {
  gemini: [],
  groq: [],
};
const summaries: Record<ChatProvider, string> = {
  gemini: "",
  groq: "",
};
let lastProvider: ChatProvider | null = null;
let hasInvalidSavedData = false;

function isChatProvider(value: unknown): value is ChatProvider {
  return value === "gemini" || value === "groq";
}

function isChatEntry(value: unknown): value is ChatEntry {
  if (!value || typeof value !== "object") {
    return false;
  }
  const entry = value as Partial<ChatEntry>;
  return (
    (entry.role === "user" || entry.role === "assistant") &&
    typeof entry.content === "string" &&
    entry.content.length <= MAX_CHAT_MESSAGE_LENGTH &&
    (entry.contextCheck === undefined ||
      (typeof entry.contextCheck === "string" && entry.contextCheck.length <= 1_000)) &&
    (entry.clarifyingQuestion === undefined ||
      (typeof entry.clarifyingQuestion === "string" &&
        entry.clarifyingQuestion.length <= 2_000))
  );
}

export function buildInitialConversationSummary(history: ChatEntry[]): string {
  const earlierEntries = history.slice(
    0,
    Math.max(0, history.length - RECENT_CONTEXT_MESSAGE_COUNT),
  );
  const selectedEntries =
    earlierEntries.length > 7
      ? [earlierEntries[0], ...earlierEntries.slice(-6)]
      : earlierEntries;
  const lines = selectedEntries.map((entry) => {
    const responseText = entry.content
      .replace(/```[\s\S]*?```/g, "[older code omitted]")
      .replace(/\s+/g, " ")
      .trim();
    const source =
      entry.role === "assistant" && entry.contextCheck
        ? `${entry.contextCheck} Outcome: ${responseText.slice(0, 100)}`
        : responseText;
    const compact = source.replace(/\s+/g, " ").trim();
    const excerpt =
      compact.length > 200
        ? `${compact.slice(0, 140)} … ${compact.slice(-40)}`
        : compact;
    return `${entry.role === "user" ? "User" : "Assistant"}: ${excerpt}`;
  });

  return lines.join("\n").slice(-MAX_CONVERSATION_SUMMARY_LENGTH);
}

function loadSavedChats(): SavedChatState {
  const emptyState: SavedChatState = {
    histories: { gemini: [], groq: [] },
    summaries: { gemini: "", groq: "" },
    lastProvider: null,
    hasInvalidData: false,
  };

  try {
    const saved = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!saved) {
      return emptyState;
    }

    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object") {
      return { ...emptyState, hasInvalidData: true };
    }

    const record = parsed as Record<string, unknown>;
    if (
      (record.version !== 1 && record.version !== 2) ||
      !record.histories ||
      typeof record.histories !== "object"
    ) {
      return { ...emptyState, hasInvalidData: true };
    }

    const storedHistories = record.histories as Record<string, unknown>;
    let hasInvalidData = false;
    const readHistory = (value: unknown): ChatEntry[] => {
      if (!Array.isArray(value)) {
        hasInvalidData = true;
        return [];
      }
      return value.filter((entry) => {
        const valid = isChatEntry(entry);
        hasInvalidData ||= !valid;
        return valid;
      });
    };

    const histories = {
      gemini: readHistory(storedHistories.gemini),
      groq: readHistory(storedHistories.groq),
    };
    let restoredSummaries: Record<ChatProvider, string>;
    if (record.version === 1) {
      restoredSummaries = {
        gemini: buildInitialConversationSummary(histories.gemini),
        groq: buildInitialConversationSummary(histories.groq),
      };
    } else if (record.summaries && typeof record.summaries === "object") {
      const storedSummaries = record.summaries as Record<string, unknown>;
      const readSummary = (provider: ChatProvider): string => {
        const summary = storedSummaries[provider];
        if (
          typeof summary !== "string" ||
          summary.length > MAX_CONVERSATION_SUMMARY_LENGTH
        ) {
          hasInvalidData = true;
          return "";
        }
        return summary;
      };
      restoredSummaries = {
        gemini: readSummary("gemini"),
        groq: readSummary("groq"),
      };
    } else {
      hasInvalidData = true;
      restoredSummaries = { gemini: "", groq: "" };
    }

    return {
      histories,
      summaries: restoredSummaries,
      lastProvider: isChatProvider(record.lastProvider) ? record.lastProvider : null,
      hasInvalidData:
        hasInvalidData ||
        (record.lastProvider !== null && !isChatProvider(record.lastProvider)),
    };
  } catch {
    return { ...emptyState, hasInvalidData: true };
  }
}

export function initializeChatbots({
  showChatbotsButton,
  drawingScreen,
  chatbotsScreen,
  onCircuitSpec,
}: ChatSetup): void {
  const backToDrawingButton = requiredElement<HTMLButtonElement>("#back-to-drawing");
  const chatbotPicker = requiredElement<HTMLDivElement>("#chatbot-picker");
  const chatbotSelectionStatus = requiredElement<HTMLParagraphElement>(
    "#chatbot-selection-status",
  );
  const providerButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-provider]"),
  );
  const chatScreen = requiredElement<HTMLElement>("#chat-screen");
  const activeProviderLabel = requiredElement<HTMLParagraphElement>(
    "#active-chat-provider",
  );
  const chatHeading = requiredElement<HTMLHeadingElement>("#chat-heading");
  const chatMessages = requiredElement<HTMLDivElement>("#chat-messages");
  const chatStatus = requiredElement<HTMLParagraphElement>("#chat-status");
  const chatForm = requiredElement<HTMLFormElement>("#chat-form");
  const chatInput = requiredElement<HTMLTextAreaElement>("#chat-input");
  const sendButton = requiredElement<HTMLButtonElement>("#send-chat");
  const switchProviderButton = requiredElement<HTMLButtonElement>(
    "#switch-chat-provider",
  );
  const copyChatButton = requiredElement<HTMLButtonElement>("#copy-chat");
  const newChatButton = requiredElement<HTMLButtonElement>("#new-chat");

  const savedChats = loadSavedChats();
  histories.gemini = savedChats.histories.gemini;
  histories.groq = savedChats.histories.groq;
  summaries.gemini = savedChats.summaries.gemini;
  summaries.groq = savedChats.summaries.groq;
  lastProvider = savedChats.lastProvider;
  hasInvalidSavedData = savedChats.hasInvalidData;

  let activeProvider: ChatProvider | null = null;
  let isSending = false;

  function persistChats(): boolean {
    try {
      localStorage.setItem(
        CHAT_STORAGE_KEY,
        JSON.stringify({
          version: 2,
          lastProvider,
          histories,
          summaries,
        }),
      );
      hasInvalidSavedData = false;
      return true;
    } catch {
      return false;
    }
  }

  function appendAssistantContent(
    container: HTMLDivElement,
    text: string,
    applyCircuitSpec: ChatSetup["onCircuitSpec"],
  ): void {
    const codeFence = /```([^\r\n`]*)\r?\n([\s\S]*?)```/g;
    let cursor = 0;
    let foundCodeBlock = false;
    let match: RegExpExecArray | null;

    while ((match = codeFence.exec(text)) !== null) {
      foundCodeBlock = true;
      const precedingText = text.slice(cursor, match.index);
      if (precedingText) {
        container.append(document.createTextNode(precedingText));
      }

      const language = match[1].trim();
      const sourceCode = match[2];
      const block = document.createElement("div");
      block.className = "chat-code-block";

      const header = document.createElement("div");
      header.className = "chat-code-header";
      const languageLabel = document.createElement("span");
      languageLabel.className = "chat-code-language";
      languageLabel.textContent = language || "Code";

      const copyButton = document.createElement("button");
      copyButton.type = "button";
      copyButton.className = "button-secondary chat-code-copy";
      copyButton.textContent = "Copy code";
      copyButton.setAttribute(
        "aria-label",
        language ? `Copy ${language} code` : "Copy code",
      );
      copyButton.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(sourceCode);
          copyButton.textContent = "Copied";
          chatStatus.textContent = `${language || "Code"} copied to clipboard.`;
        } catch {
          chatStatus.textContent =
            "Could not copy code. Check clipboard permissions and try again.";
        }
      });

      const actions = document.createElement("div");
      actions.className = "chat-code-actions";
      actions.append(copyButton);

      const circuitSpec = parseCircuitSpecBlock(sourceCode, language);
      if (circuitSpec) {
        const drawCircuitButton = document.createElement("button");
        drawCircuitButton.type = "button";
        drawCircuitButton.className = "button-secondary chat-code-apply";
        drawCircuitButton.textContent = "Draw circuit";
        drawCircuitButton.addEventListener("click", () => {
          const result = applyCircuitSpec(circuitSpec, true);
          if (result === "drawn") {
            chatStatus.textContent = "Circuit applied and drawn.";
          } else if (result === "not-drawn") {
            chatStatus.textContent =
              "This circuit could not be drawn. The editor and current preview were left unchanged.";
          }
        });
        actions.append(drawCircuitButton);
      }

      header.append(languageLabel, actions);
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      code.textContent = sourceCode;
      pre.append(code);
      block.append(header, pre);
      container.append(block);

      cursor = match.index + match[0].length;
    }

    if (!foundCodeBlock) {
      container.textContent = text;
      return;
    }

    const trailingText = text.slice(cursor);
    if (trailingText) {
      container.append(document.createTextNode(trailingText));
    }
  }

  function renderConversation(provider: ChatProvider): void {
    chatMessages.replaceChildren();
    const history = histories[provider];

    if (history.length === 0) {
      const welcome = document.createElement("p");
      welcome.className = "chat-empty-state";
      welcome.textContent =
        "Describe the parts and how they connect to get a complete CircuitSpec automatically. Greetings, explanations, and unrelated questions stay conversational.";
      chatMessages.append(welcome);
      return;
    }

    for (const entry of history) {
      const message = document.createElement("article");
      message.className = `chat-message chat-message--${entry.role}`;

      const role = document.createElement("span");
      role.className = "chat-message-role";
      role.textContent = entry.role === "user" ? "You" : provider === "gemini" ? "Gemini" : "Groq";
      message.append(role);

      if (entry.contextCheck) {
        const context = document.createElement("p");
        context.className = "chat-context-check";
        const label = document.createElement("strong");
        label.textContent = "Context check: ";
        context.append(label, document.createTextNode(entry.contextCheck));
        message.append(context);
      }

      const content = document.createElement("div");
      content.className = "chat-message-content";
      if (entry.role === "assistant") {
        appendAssistantContent(content, entry.content, onCircuitSpec);
      } else {
        content.textContent = entry.content;
      }
      message.append(content);

      if (entry.clarifyingQuestion) {
        const question = document.createElement("p");
        question.className = "chat-clarifying-question";
        question.textContent = entry.clarifyingQuestion;
        message.append(question);
      }

      chatMessages.append(message);
    }

    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function showProviderPicker(): void {
    activeProvider = null;
    chatbotPicker.hidden = false;
    chatScreen.hidden = true;
    chatStatus.textContent = "";
    chatbotSelectionStatus.textContent =
      "Chats are saved in this browser. Chatbots returns to your last conversation.";
    requiredElement<HTMLHeadingElement>("#chatbots-heading").focus();
  }

  function openChat(provider: ChatProvider): void {
    activeProvider = provider;
    lastProvider = provider;
    chatbotPicker.hidden = true;
    chatScreen.hidden = false;
    const providerName = provider === "gemini" ? "Gemini" : "Groq";
    activeProviderLabel.textContent = providerName;
    chatHeading.textContent = `Chat with ${providerName}`;
    newChatButton.setAttribute("aria-label", `Start a new ${providerName} chat`);
    for (const button of providerButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.provider === provider));
    }
    const lastEntry = histories[provider].at(-1);
    const savedDataNeedsReview = hasInvalidSavedData;
    if (!persistChats()) {
      chatStatus.textContent = "This browser could not save your chat. It may be lost after you close the page.";
    } else if (savedDataNeedsReview) {
      chatStatus.textContent = "Some saved chat data could not be restored.";
    } else if (lastEntry?.role === "user") {
      chatStatus.textContent =
        "Your last message was saved, but its reply did not finish. Send it again to retry.";
    } else {
      chatStatus.textContent = "";
    }
    renderConversation(provider);
    chatHeading.focus();
    chatInput.focus();
  }

  showChatbotsButton.addEventListener("click", () => {
    drawingScreen.hidden = true;
    chatbotsScreen.hidden = false;
    if (lastProvider) {
      openChat(lastProvider);
    } else {
      showProviderPicker();
    }
  });

  backToDrawingButton.addEventListener("click", () => {
    chatbotsScreen.hidden = true;
    drawingScreen.hidden = false;
    showChatbotsButton.focus();
  });

  for (const button of providerButtons) {
    button.addEventListener("click", () => {
      const provider = button.dataset.provider;
      if (provider === "gemini" || provider === "groq") {
        openChat(provider);
      }
    });
  }

  switchProviderButton.addEventListener("click", showProviderPicker);

  copyChatButton.addEventListener("click", async () => {
    if (!activeProvider) {
      return;
    }

    const history = histories[activeProvider];
    if (history.length === 0) {
      chatStatus.textContent = "There are no messages to copy yet.";
      return;
    }

    const providerName = activeProvider === "gemini" ? "Gemini" : "Groq";
    const transcript = history
      .map((entry) => {
        const lines = [
          `${entry.role === "user" ? "You" : providerName}:`,
        ];
        if (entry.contextCheck) {
          lines.push(`Context check: ${entry.contextCheck}`);
        }
        lines.push(entry.content);
        if (entry.clarifyingQuestion) {
          lines.push(`Question: ${entry.clarifyingQuestion}`);
        }
        return lines.join("\n");
      })
      .join("\n\n");

    try {
      await navigator.clipboard.writeText(transcript);
      chatStatus.textContent = "Conversation copied to clipboard.";
    } catch {
      chatStatus.textContent =
        "Could not copy the conversation. Check clipboard permissions and try again.";
    }
  });

  newChatButton.addEventListener("click", () => {
    if (!activeProvider || isSending) {
      return;
    }
    histories[activeProvider] = [];
    summaries[activeProvider] = "";
    chatStatus.textContent = persistChats()
      ? "New chat started."
      : "This browser could not save the new chat.";
    renderConversation(activeProvider);
    chatInput.focus();
  });

  chatForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const provider = activeProvider;
    const content = chatInput.value.trim();
    if (!provider || !content || isSending) {
      return;
    }
    if (content.length > MAX_CHAT_MESSAGE_LENGTH) {
      chatStatus.textContent =
        `This message has ${content.length.toLocaleString()} characters. ` +
        `The current limit is ${MAX_CHAT_MESSAGE_LENGTH.toLocaleString()}; your text is still in the box.`;
      return;
    }

    const history = histories[provider];
    const userMessage: ChatEntry = { role: "user", content };
    history.push(userMessage);
    chatInput.value = "";
    const messageSaved = persistChats();
    chatStatus.textContent = messageSaved
      ? "Preparing a reply and checking the conversation context…"
      : "Sending your message, but this browser could not save it.";
    isSending = true;
    sendButton.disabled = true;
    switchProviderButton.disabled = true;
    newChatButton.disabled = true;
    renderConversation(provider);

    try {
      const messages = history
        .slice(-RECENT_CONTEXT_MESSAGE_COUNT)
        .map(({ role, content: messageContent }) => ({
          role,
          content: messageContent,
        }));
      const response = await fetch(
        `${import.meta.env.BASE_URL}api/chat/${provider}`,
        {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages,
          conversationSummary: summaries[provider],
        }),
        },
      );
      const result = (await response.json().catch(() => null)) as
        | ChatReply
        | { error?: string }
        | null;

      if (!response.ok) {
        const errorMessage =
          result && "error" in result && typeof result.error === "string"
            ? result.error
            : "The chat request failed. Please try again.";
        throw new Error(errorMessage);
      }
      if (
        !result ||
        !("reply" in result) ||
        typeof result.reply !== "string" ||
        typeof result.contextCheck !== "string" ||
        typeof result.clarifyingQuestion !== "string" ||
        typeof result.conversationSummary !== "string" ||
        result.conversationSummary.length > MAX_CONVERSATION_SUMMARY_LENGTH
      ) {
        throw new Error("The chat server returned an invalid response. Please try again.");
      }

      summaries[provider] = result.conversationSummary;
      history.push({
        role: "assistant",
        content: result.reply,
        contextCheck: result.contextCheck,
        clarifyingQuestion: result.clarifyingQuestion,
      });
      const historySaved = persistChats();
      const circuitSpec = findCircuitSpecInReply(result.reply);
      if (circuitSpec) {
        const applyResult = onCircuitSpec(circuitSpec, false);
        if (applyResult === "drawn") {
          chatStatus.textContent = historySaved
            ? ""
            : "Circuit drawn, but this browser could not save the chat.";
        } else if (applyResult === "editor-has-unsaved-changes") {
          chatStatus.textContent =
            "The circuit passed the server checks. Your editor has unsaved changes; use Draw circuit in the message to replace them.";
        } else {
          chatStatus.textContent =
            "The circuit passed the server checks but could not be drawn locally. Its spec is still available in the message.";
        }
      } else {
        chatStatus.textContent = historySaved
          ? ""
          : "Reply received, but this browser could not save your chat.";
      }
    } catch (error) {
      const failedMessageIndex = history.indexOf(userMessage);
      if (failedMessageIndex >= 0) {
        history.splice(failedMessageIndex, 1);
      }
      const historySaved = persistChats();
      chatInput.value = content;
      chatStatus.textContent =
        `${error instanceof Error ? error.message : "The chat request failed. Please try again."}${historySaved ? "" : " This browser could not save your chat."}`;
    } finally {
      isSending = false;
      sendButton.disabled = false;
      switchProviderButton.disabled = false;
      newChatButton.disabled = false;
      renderConversation(provider);
      chatInput.focus();
    }
  });

  chatInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      chatForm.requestSubmit();
    }
  });
}

function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`CircuitDraw chatbot is missing "${selector}".`);
  }
  return element;
}
