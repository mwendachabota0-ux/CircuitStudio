# CircuitStudio workbench auto-focus

## Request

After the authenticated workbench has been open for one minute, scroll to the conversational workbench section so the page heading and content above it move out of view. Keep normal page scrolling available afterward.

## Implementation

The workbench schedules a single `scrollIntoView` call for the conversational workbench section 60 seconds after mount. This scrolls the page heading and content above it out of view. Unmounting clears the timer. The scroll is smooth unless the browser requests reduced motion. No scroll locking or repeated scroll behavior is added.

## Verification

- The CircuitStudio web workflow restarted and Vite served successfully.
- The preview capture showed the public landing page because the capture browser was signed out; it could not visually verify the authenticated workbench or the 60-second scroll.
- `pnpm --filter @workspace/circuit-studio run typecheck` reports one existing TypeScript error: `BUILD_MODE_STANDBY_MESSAGE` is undefined in `circuit-builder-chat.tsx`. No error points to the scroll target change.

## Current status

Implemented. The timer targets the conversational workbench section, so its heading and everything above it scroll out of view. A signed-in browser session is still needed to verify the behavior interactively after the one-minute delay.
