# agent-artifacts examples

These examples show `agent-artifacts` with real agent SDKs. They all create the same `revenue-report` artifact: the model receives a short description, while the application stores a reusable recipe and can resolve pages later.

From the repository root:

```bash
bun run build
cd examples
bun install
```

Run the server-side examples:

```bash
OPENAI_API_KEY=... bun run openai
OPENAI_API_KEY=... bun run vercel
ANTHROPIC_API_KEY=... bun run claude
```

Run the React example:

```bash
cd react-nextjs
bun install
bun run dev
```

The examples use `createMemoryStore()` so they are easy to run. Real applications should implement `ArtifactStore` against Postgres, SQLite, Redis, S3 metadata, or whatever persistence layer owns the agent thread.
