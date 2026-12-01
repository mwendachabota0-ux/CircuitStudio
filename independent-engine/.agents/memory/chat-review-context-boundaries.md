---
name: Chat review context boundaries
description: Keep second-pass chatbot review grounded in the real conversation and avoid summarizing internal review instructions.
---

For a chatbot's second-pass review, keep review instructions and the draft outside the user-visible conversation transcript. Pass the actual conversation ending with the user's latest message, and tell the reviewer to summarize that message in its short context check.

**Why:** A provider test showed the reviewer could summarize an internal review instruction instead of the user's intent when that instruction was appended as a user turn.

**How to apply:** Use this boundary whenever a model reviews its own draft and returns a user-facing context summary.
