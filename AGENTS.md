# Agent Guidelines

## Build & Test Commands
- Run: `bun run index.ts` or `bun run <file>.ts`
- Type check: `bun tsc --noEmit`
- No test suite currently configured

## Code Style
- **Runtime**: Bun with TypeScript ESNext, bundler module resolution
- **Types**: Define all schemas in `/types/` using Zod v4; export schemas and infer types with `z.infer<typeof Schema>`
- **Naming**: `snake_case` for methods/properties, `PascalCase` for classes/types/schemas
- **Imports**: Use `.ts` extensions explicitly; import from `zod/v4` not `zod`
- **Async**: Always use `async/await`, never callbacks or raw promises
- **Error handling**: Throw `Error` objects with descriptive messages; consider `neverthrow` Result types for expected errors
- **Validation**: Parse all external data with Zod schemas using `.parse()` (throws) or `.safeParse()` (returns Result)
- **Streams**: Use `ReadableStream` with `TransformStream` for streaming APIs; leverage `pipeThrough()` chaining
- **Classes**: Use `readonly` for immutable properties; prefer private methods with `private` keyword
- **Discriminated unions**: Use Zod's `.discriminatedUnion()` for type-safe variants with `type` field
- **Null handling**: Use `optional()` in Zod schemas; prefer nullish coalescing `??` over `||`
- **Formatting**: 2-space indentation, no semicolons optional (project uses them), trailing commas in multiline

## Architecture
- Main class: `Copilot` handles auth, models, and streaming completions
- All API types defined as Zod schemas in `types/completions.ts` and `types/responses.ts`
- Stream parsing utility in `utils.ts` uses EventSource format
