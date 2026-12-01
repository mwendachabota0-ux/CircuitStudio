# CircuitSpec review loop

**Updated:** 2026-12-01
**Status:** Implemented; signed-in manual verification remains pending.

## User flow

1. A successful Playground Gemini build is parsed and staged as a proposal. The JSON remains copyable, but the schematic preview is hidden and nothing is applied.
2. The user chooses **Ready for review** to run CircuitDraw structural and topology checks on that candidate.
3. A passing report reveals the schematic preview. Blocking findings are shown with the full report; the user can add a note and send both to the same Playground Gemini build flow for a revised candidate.
4. Gemini iteration includes the complete current CircuitSpec, original request and design goals, exact review findings, optional user feedback, and prior session history. Returned candidates remain staged. If Gemini returns no complete CircuitSpec, the existing staged draft stays available.
5. The user may request an optional image-based review in one action. Circuit Studio creates the rendered image in memory and sends it through the existing shared Groq vision route; image review findings are advisory and no prepared-image preview is shown.
6. The user explicitly chooses **Apply to workbench**. Applying is available only after structural checks pass; image review is optional. If the workbench changed since staging, the user must confirm before the candidate replaces it.
7. The review session remains saved after apply. Later Build edits continue the same Gemini conversation from the applied CircuitSpec rather than starting a fresh Playground one-shot.

## Recovery behavior

- Generation, validation, vision-review, and cancellation errors preserve the active spec and available reports.
- Structural/topology findings gate applying; visual findings and warnings do not.
- Review cancellation does not stop unrelated chat or generation work.
- Structural validation is not electrical simulation, electrical correctness, or safety certification.

## Reused services

- CircuitSpec generation uses the authenticated build endpoint in the main CircuitStudio app and account-aware Gemini usage handling.
- Optional vision review uses the existing CircuitStudio vision-review route and shared `@workspace/groq-vision-review` implementation. Prompt, response shape, key rotation, and image-size handling are not duplicated.

## Verification

- `pnpm --filter @workspace/circuit-studio run typecheck` passes.
- The `/studio` render crash from the missing review-image state was fixed by generating and sending the image in the same action; the app-specific typecheck passes.
- `pnpm run typecheck:libs` remains blocked by existing errors in the shared `circuit-ai-tools` package; those errors are outside this UI change.
- At the time of the original verification, CircuitStudio, the root API, and the standalone Playground services started successfully; the standalone services have since been removed.
- At that time, the main app, API health endpoint, and `/circuit-draw-playground/` returned HTTP 200. The standalone route no longer exists.
- The app test suite was not run, as requested. The preview browser cannot sign in, so the signed-in review interactions still need a manual pass.
- The nested Playground workspace now resolves its Vite catalog to 8.4.0; the firewall rejected the previously locked Vite 7.3.7 tarball.
