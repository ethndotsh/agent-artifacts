# React / Next.js example

This example renders a stored assistant message with `ContentRenderer`. The message contains normal text plus an artifact tag. The `revenue-report` artifact is rendered by `RevenueTable`, which fetches pages from a Next.js route backed by `AgentArtifacts.getPage()`.

From the repository root:

```bash
bun run build
cd examples/react-nextjs
bun install
bun run dev
```

Then open http://localhost:3000.

This example uses an in-memory store for clarity. In production, replace `createMemoryStore()` with your database-backed `ArtifactStore` so artifacts survive process restarts and serverless cold starts.
