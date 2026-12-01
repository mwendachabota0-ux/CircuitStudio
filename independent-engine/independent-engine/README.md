# Independent circuit engine

This folder groups the standalone circuit tools:

- [`circuit-draw/`](./circuit-draw/) contains the renderer, validator, and
  playground UI.
- [`circuit-spec-generator/`](./circuit-spec-generator/) contains the
  deterministic circuit-spec examples and generator.
- [`circuit-geometry/`](./circuit-geometry/) contains the component schemas
  and pin geometry used by the renderer and validation tools.

## Run the playground

Requirements: Node.js 22.9 or later and pnpm.

```powershell
pnpm install
```

Start the manual drawing interface:

```powershell
pnpm dev
```

The standalone Groq image-review interface is available at
`http://127.0.0.1:5173/groq-vision-review.html`. It requires the API server
below; uploaded images are sent to Groq for analysis and are not saved by the
app.

The standalone chat UI also needs the API server. In a second terminal, from
the `independent-engine` workspace root, run:

```powershell
pnpm --filter @workspace/api-server dev
```

The chat UI proxies `/api` requests to the API server's `PORT` from the
repository-root `.env` (default `3000`). The API server loads `.env` from the
API-server directory, this engine workspace root, or the repository root. Use
the key names listed in `../.env.example` and restart the API server after
changing `.env`. For Groq fallback, configure `GROQ_API_KEY` and any additional
keys as `GROQ_API_KEY_1` through `GROQ_API_KEY_10`. On key-specific quota
errors, the server tries each configured key. Short-window per-minute errors
currently also rotate through all configured keys for temporary testing; a
provider-wide limit may still reject each key.

Long chats keep the full transcript visible and saved in the browser, while AI
requests use a compact per-provider memory and the eight most recent messages.
The existing context-review call refreshes that memory, so no extra
summarization request is made. Older saved chats are locally condensed when
first reopened. Long new messages are split at natural boundaries into ordered,
verbatim parts in the same provider request; the parts concatenate to the
original message, with no extra AI call.

Use `pnpm test` to run the package tests, `pnpm build` to build the playground,
and `pnpm typecheck` to check the TypeScript packages.

Generated circuit files are written to this folder's
`generated-artifacts/` directory.

Both Gemini and Groq can use the same local circuit tools: component pin
references, checked example search, topology materialization, CircuitDraw
validation, and sequential repair. New chats assume a circuit description is
a request for complete CircuitSpec JSON; greetings, explanation questions, and
clear topic changes remain ordinary chat. When the user changes topics, the
previous conversation summary is omitted for that turn.

Generated circuits are checked against the requested pin-to-net topology as
well as structure and rendering. Rendering successfully alone does not confirm
that wiring matches the request. The engine does not simulate electrical
behavior or certify component ratings.
