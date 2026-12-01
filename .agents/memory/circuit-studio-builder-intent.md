---
name: Circuit Studio builder intent
description: How Circuit Studio should infer whether a conversation calls for a schematic proposal.
---

## Conversation mode and intent

New conversations start in Chat. A session's selected mode remains active across messages and AI responses; only an explicit user action changes it. Clearing or starting a new conversation resets to Chat, while restoring a history session restores its saved mode. Typed build requests and affirmative replies stay in Chat and leave work on standby; keep that request available across follow-up Chat turns so its older **Build now** button and the top Build tab can both start the same pending work. Either action starts the standby work immediately, without a confirmation dialog. Submitting while already in Build mode also sends directly to Gemini. In the standalone CircuitDraw Playground, automatically place and draw an AI-returned CircuitSpec only after server validation succeeds. Keep an edited spec untouched and require an explicit Draw circuit action before replacing it.

Unfinished Chat-mode conversations are valid history sessions even when no circuit has been built. Save them as the user chats, and restore their messages and Chat mode so the user can resume clarifying and choose Build later.

**Why:** The user requires Chat as the default for new conversations and explicitly asked that Build mode not switch back to Chat unless they choose to, clear the conversation, or start a new one. They later asked to automate the standalone Playground's manual Gemini-spec, validation, repair, and drawing cycle, and requested that choosing Build send directly without another confirmation.

**How to apply:** Never switch modes in response to an AI result. Restore the saved mode for an existing history session, and keep typed build requests on standby across follow-up Chat messages until the user selects Build or explicitly declines; recover an older approval action from the conversation if needed. In the standalone Playground, use the existing server-side validation and repair loop, then draw a returned CircuitSpec automatically only when the editor has no unsaved changes; otherwise leave the editor and preview intact and show an explicit action to apply the generated circuit. In CircuitStudio, retain the review session after apply and use the latest active spec for follow-up Build requests.

## Applied review continuation

After a staged CircuitSpec is explicitly applied, later Build edits must continue that same review conversation from the complete applied spec, with its saved goals and reports. Do not start a fresh Playground one-shot for those edits.

**Why:** The user specified that every post-apply edit should use the current applied CircuitSpec in the same Gemini conversation rather than restarting generation.

**How to apply:** Keep the review session after apply and use the latest active spec and saved session context for follow-up Build requests.

## Visual-feedback revisions

After Groq Vision reviews a drawing, send its findings and the current CircuitSpec to the same Playground Gemini Build flow used for normal builds. Do not route this revision through the legacy Studio repair runner or show its rejected-proposal/correction interface for the Playground revision.

**Why:** The user confirmed that the existing Playground stages are correct and asked for only the post-vision handoff to change.

**How to apply:** Keep the Groq visual review stage intact, convert its prioritized findings into advisory Gemini build context, and stage the returned proposal through the Playground path without marking the current proposal as rejected.

## Private Chat continuity

Chat mode must send each user message to the AI instead of substituting a fixed local reply. Carry context between turns with recent messages and a compact per-session summary, and keep that summary out of the visible conversation.

**Why:** The user wants Chat mode to retain context like the Playground chatbot while keeping context notes as private background for the AI.

**How to apply:** Save and restore the summary with its conversation, pass it as untrusted background context, clear prior-topic context when the user changes topics, and do not add a visible context summary or context-check line. Preserve the existing Chat/Build authorization boundary.

## Interrupted request resend

After a refresh interrupts an in-flight builder reply, keep its submitted message visible and offer **Resend** from the existing composer. Resending must replay the saved request without inserting another visible user message. Use **Resend** only for refresh recovery; keep **Retry** for ordinary failures.

**Why:** The user asked to recover interrupted replies without duplicating the message already shown in chat.

**How to apply:** Persist an interruption marker during recovery, send the saved request through the existing retry path, and let only the assistant response append to visible history.

## Optional visual-review lessons

Only ask Gemini to prepare a reusable drawing lesson after the user clicks **Save lesson**. A visual review or applying its circuit must not trigger lesson generation or saving. **Not now**, closing the prompt, or declining must make no Gemini lesson request and save no lesson.

**Why:** The user explicitly wants control over whether a good circuit drawing is saved as a lesson and does not want Gemini used for lesson preparation unless they choose Save lesson.

**How to apply:** Keep lesson generation and persistence behind the explicit Save lesson action. Offer the choice only after a Good or Excellent visual review is applied, and keep Save and Not now equally available if generation fails.
