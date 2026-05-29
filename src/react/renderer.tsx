import type { ComponentType, ReactNode } from "react";
import { ContentBuilder } from "../content.ts";
import type { ArtifactRef } from "../types.ts";

export type ArtifactComponentProps = {
  id: string;
  kind: string;
  meta: Record<string, unknown> | null;
};

export type ComponentMap = Partial<
  Record<string, ComponentType<ArtifactComponentProps>>
>;

export interface ContentRendererProps {
  /** Serialized message string produced by ContentBuilder.toString(). */
  content: string;
  /**
   * Map of artifact ID → ref. Usually comes from your thread/message state.
   * The renderer looks up kind and meta for each artifact ref found in content.
   */
  artifacts: Record<string, ArtifactRef> | Map<string, ArtifactRef>;
  /**
   * Map of artifact kind → React component.
   * The component receives { id, kind, meta } — owns its own data fetching.
   */
  components: ComponentMap;
  /** Rendered when no component is registered for an artifact's kind. */
  fallback?: ComponentType<ArtifactComponentProps>;
  /** Rendered for text blocks. Defaults to a plain <span>. */
  renderText?: (text: string, index: number) => ReactNode;
}

/**
 * Parses a serialized message string and renders each block:
 * - Text blocks → renderText() (or a plain span by default)
 * - Artifact refs → the matching component from the components map
 *
 * This is the @portabletext/react equivalent for agent-artifacts.
 * It dispatches to YOUR components — it does not own any rendering logic.
 */
export function ContentRenderer({
  content,
  artifacts,
  components,
  fallback: Fallback,
  renderText,
}: ContentRendererProps): ReactNode {
  const blocks = ContentBuilder.parse(content);
  const getRef = (id: string): ArtifactRef | undefined =>
    artifacts instanceof Map ? artifacts.get(id) : artifacts[id];

  return blocks.map((block, i) => {
    if (block.type === "text") {
      return renderText ? (
        renderText(block.text, i)
      ) : (
        <span key={i}>{block.text}</span>
      );
    }

    const ref = getRef(block.id);
    const kind = ref?.kind ?? block.id;
    const Component = components[kind];

    if (Component) {
      return (
        <Component
          key={block.id}
          id={block.id}
          kind={kind}
          meta={ref?.meta ?? null}
        />
      );
    }

    if (Fallback) {
      return (
        <Fallback
          key={block.id}
          id={block.id}
          kind={kind}
          meta={ref?.meta ?? null}
        />
      );
    }

    return null;
  });
}
