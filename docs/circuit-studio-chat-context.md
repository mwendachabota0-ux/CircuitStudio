# CircuitStudio Chat context

## Request

Chat mode should answer with the AI and retain useful context across turns. The carry-over notes should help the model but stay out of the visible conversation, following the Playground chatbot's summary pattern.

## Behavior and boundaries

- Each Chat-mode message uses the authenticated Circuit Studio builder endpoint; ordinary messages are no longer answered with a fixed local sentence.
- The request includes up to eight recent messages and a compact summary of older conversation turns.
- The summary is saved with the conversation session and restored with account history. Legacy sessions reconstruct a compact summary from older turns when needed.
- The server gives the model the summary as untrusted background context, prioritizes the latest user message, and drops prior context on an unrelated topic change.
- The summary is never rendered as a message or working note. No visible context-check panel was added.
- Chat-mode build requests still require the user to select Build before a proposal is generated.
- Applying a validated proposal returns the existing conversation to Chat without clearing its messages, summary, brief, or applied workbench spec.
- Chat can clarify requested edits before asking for Build; the approved Build request carries the current CircuitSpec as its baseline so unrelated circuit parts stay intact.

## Implementation

- `artifacts/circuit-studio/src/lib/circuit-builder-context.ts` handles summary normalization and reconstruction from older saved messages.
- `artifacts/api-server/src/lib/circuitBuilderConversationContext.ts` bounds and formats hidden context and detects topic changes.
- `lib/api-spec/openapi.yaml` defines the hidden summary on the chat request, response, and saved history record.
- `artifacts/api-server/src/routes/circuitBuilder.ts` injects context into the existing Gemini request and returns the updated private summary.

## Verification status

- The four focused client context tests and four server context tests pass.
- API code generation emitted the updated request, response, and saved-session schemas. Its trailing workspace typecheck fails on unrelated errors under `independent-engine`.
- The API server rebuilt and started successfully; logs include successful `/api/circuits/build-chat` and saved-history requests.
- The signed-out preview capture shows the public landing page, so the authenticated chat UI was not visually verified.
- The CircuitStudio package typecheck remains blocked by the existing undefined `BUILD_MODE_STANDBY_MESSAGE` symbol in `circuit-builder-chat.tsx`; it reports no errors in the context changes.
