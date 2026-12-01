---
name: Circuit Studio builder intent
description: How Circuit Studio should infer whether a conversation calls for a schematic proposal.
---

## Conversation mode and intent

New conversations start in Chat. A session's mode remains active across messages and AI responses unless the user changes it or a proposal is successfully applied, which returns the same session to Chat. Clearing or starting a new conversation resets to Chat, while restoring a history session restores its saved mode. Typed build requests and affirmative replies stay in Chat and leave work on standby; keep that request available across follow-up Chat turns so its older **Build now** button and the top Build tab can both start the same pending work. Either action starts the standby work immediately, without a confirmation dialog. Submitting while already in Build mode also sends directly to Gemini.

Unfinished Chat-mode conversations are valid history sessions even when no circuit has been built. Save them as the user chats, and restore their messages and Chat mode so the user can resume clarifying and choose Build later.

**Why:** The user requires Chat as the default for new conversations and wants an applied proposal to return to Chat, while preserving the existing manual Chat/Build authorization boundary. Choosing Build should send directly without another confirmation.

**How to apply:** Restore the saved mode for an existing history session, and keep typed build requests on standby across follow-up Chat messages until the user selects Build or explicitly declines; recover an older approval action from the conversation if needed. After a validated proposal is applied, return that conversation to Chat without clearing its messages, brief, summary, or current workbench spec. In CircuitStudio, pass the latest applied spec as the baseline for follow-up Build requests and preserve unrelated parts.

## Applied review continuation

After a staged CircuitSpec is explicitly applied, later Build edits must continue the same saved conversation from the complete applied spec, with its saved goals and reports. Do not treat an edit as a new unrelated circuit.

**Why:** The user wants Chat to clarify follow-up changes, then have Build apply only those changes to the circuit already on the workbench.

**How to apply:** Keep the conversation, brief, summary, and applied spec after apply. Use the latest active spec and saved session context for follow-up Build requests, preserving unrelated elements and connections unless the user requests a replacement.

## Visual-feedback revisions

Visual review is one action: generate the rendered image in memory and send it to Groq Vision without showing a separate prepared-image preview. Persist the completed report with its conversation, restore it after refresh, and keep it visible after the proposal is applied. After Groq Vision reviews a drawing, send its findings and the current CircuitSpec to the normal CircuitStudio Build flow. Do not route this revision through the legacy repair runner or show rejected-proposal/correction UI.

**Why:** The user wants one click to run visual review, the report to remain available after refresh, and no repeat review just to see a result already produced.

**How to apply:** Keep completed reports in the saved review session and account history, restore them for the matching proposal, and use the existing stop-review control while Groq is working. Convert prioritized findings into advisory Gemini build context, and stage the returned proposal in CircuitStudio's build review flow without marking the current proposal as rejected.

## Private Chat continuity

Chat mode must send each user message to the AI instead of substituting a fixed local reply. Carry context between turns with recent messages and a compact per-session summary, and keep that summary out of the visible conversation.

**Why:** The user wants Chat mode to retain context between turns while keeping context notes as private background for the AI.

**How to apply:** Save and restore the summary with its conversation, pass it as untrusted background context, clear prior-topic context when the user changes topics, and do not add a visible context summary or context-check line. Preserve the existing Chat/Build authorization boundary.

## Interrupted request resend

After a refresh interrupts an in-flight builder reply, keep its submitted message visible and offer **Resend** from the existing composer. Resending must replay the saved request without inserting another visible user message. Use **Resend** only for refresh recovery; keep **Retry** for ordinary failures.

**Why:** The user asked to recover interrupted replies without duplicating the message already shown in chat.

**How to apply:** Persist an interruption marker during recovery, send the saved request through the existing retry path, and let only the assistant response append to visible history.

## Optional visual-review lessons

Only ask Gemini to prepare a reusable drawing lesson after the user clicks **Save lesson**. A visual review or applying its circuit must not trigger lesson generation or saving. **Not now**, closing the prompt, or declining must make no Gemini lesson request and save no lesson.

**Why:** The user explicitly wants control over whether a good circuit drawing is saved as a lesson and does not want Gemini used for lesson preparation unless they choose Save lesson.

**How to apply:** Keep lesson generation and persistence behind the explicit Save lesson action. Offer the choice only after a Good or Excellent visual review is applied, and keep Save and Not now equally available if generation fails.
