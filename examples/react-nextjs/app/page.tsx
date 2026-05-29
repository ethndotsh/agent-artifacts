import { ContentRenderer } from "agent-artifacts/react";
import { getDemoMessage } from "./artifacts";
import { RevenueTable } from "./RevenueTable";

export default async function Page() {
  const message = await getDemoMessage();
  const refsById = Object.fromEntries(message.refs.map((ref) => [ref.id, ref]));

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", margin: "40px auto", maxWidth: 900 }}>
      <h1>agent-artifacts + React</h1>
      <p>
        This page renders stored assistant content. Text stays text; artifact tags dispatch to
        React components that fetch their own data.
      </p>
      <ContentRenderer
        content={message.content}
        artifacts={refsById}
        components={{ "revenue-report": RevenueTable }}
        renderText={(text, index) => <p key={index}>{text}</p>}
      />
    </main>
  );
}
