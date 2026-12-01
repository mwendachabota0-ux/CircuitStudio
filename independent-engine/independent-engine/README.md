# Independent circuit engine

This folder groups reusable circuit-engine packages used by CircuitStudio:

- [`circuit-draw/`](./circuit-draw/) contains the renderer, validator, and
  topology materializer.
- [`circuit-spec-generator/`](./circuit-spec-generator/) contains the
  deterministic circuit-spec examples and generator.
- [`circuit-geometry/`](./circuit-geometry/) contains the component schemas
  and pin geometry used by the renderer and validation tools.

Run `pnpm test` for the engine package checks and `pnpm typecheck` for the
TypeScript packages.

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
