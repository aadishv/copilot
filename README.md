# copilot

A minimal, WIP implementation of the GitHub Copilot API. Progress:
- [X] Auth
- [X] Fetch models
- [X] Completions API
- [ ] Responses API
- [ ] Embeddings & autocomplete API
- [ ] AI SDK Provider

Built using Zod, TypeScript, and a small amount of other utility libraries. The goal was to see how little code it'd take to successfully reimplement a significant portion of the Copilot API – the answer is not much! The bigger overarching plan is to make a standardized Copilot TypeScript API, instead of the several copies all floating around, none of which implement full functionality. This could then be integrated into tools like the [Pi coding agent](https://github.com/badlogic/pi-mono), any application using the Vercel AI SDK, etc. 

A huge thanks to [Zed's implementation](https://github.com/zed-industries/zed/tree/4a713ca87c8123553bf2736b8b75efa5fe393183/crates/copilot) of this API; the vast majority of this codebase is just a transpilation of that code to TypeScript. I also used [OpenCode's auth implementation](https://github.com/sst/opencode-github-copilot) because Zed uses the Copilot autocomplete LSP to do authentication, which I wanted to avoid.

---

To install dependencies:

```bash
bun install
```

To run:

```bash
bun run index.ts
```

This project was created using `bun init` in bun v1.3.3. [Bun](https://bun.com) is a fast all-in-one JavaScript runtime.
