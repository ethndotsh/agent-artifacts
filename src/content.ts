import type { ContentBlock } from "./types.ts";

// Stored message strings look like:
//
//   "Here are the results:\n\n<artifact id=\"abc-123\"/>\n\nLet me know..."

const ARTIFACT_TAG_RE = /<artifact\s+id="([^"]+)"\s*\/>/g;
const ARTIFACT_TAG_STRICT_RE = /^<artifact\s+id="([^"]+)"\s*\/>$/;

function serializeBlock(block: ContentBlock): string {
  if (block.type === "text") return block.text;
  return `<artifact id="${block.id}"/>`;
}

/**
 * Accumulates a stream of text deltas and artifact refs into a
 * serializable message string.
 *
 * Used inside ArtifactTurn — not exported directly, accessed via turn.content.
 */
export class ContentBuilder {
  private readonly blocks: ContentBlock[] = [];

  /** Append a text delta. Consecutive text blocks are merged. */
  text(delta: string): this {
    if (!delta) return this;
    const last = this.blocks[this.blocks.length - 1];
    if (last?.type === "text") {
      last.text += delta;
    } else {
      this.blocks.push({ type: "text", text: delta });
    }
    return this;
  }

  /** Append an artifact reference. Deduplicates by id. */
  artifact(id: string): this {
    if (!id) return this;
    if (this.blocks.some((b) => b.type === "artifact" && b.id === id)) return this;
    this.blocks.push({ type: "artifact", id });
    return this;
  }

  /** Serialize to a storable string. */
  toString(): string {
    return this.blocks
      .map(serializeBlock)
      .filter((s) => s.length > 0)
      .join("\n\n");
  }

  /** The parsed blocks (useful for inspection and testing). */
  get parsed(): ContentBlock[] {
    return [...this.blocks];
  }

  /**
   * Parse a stored message string back into ContentBlocks.
   * Splits on artifact tags, preserving order and surrounding text.
   */
  static parse(content: string): ContentBlock[] {
    const blocks: ContentBlock[] = [];
    let lastIndex = 0;

    ARTIFACT_TAG_RE.lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = ARTIFACT_TAG_RE.exec(content)) !== null) {
      const textBefore = content.slice(lastIndex, match.index).trim();
      if (textBefore) blocks.push({ type: "text", text: textBefore });
      blocks.push({ type: "artifact", id: match[1] as string });
      lastIndex = match.index + match[0].length;
    }

    const textAfter = content.slice(lastIndex).trim();
    if (textAfter) blocks.push({ type: "text", text: textAfter });

    return blocks;
  }

  /** Extract just the artifact IDs referenced in a content string. */
  static artifactIds(content: string): string[] {
    return ContentBuilder.parse(content)
      .filter((b): b is Extract<ContentBlock, { type: "artifact" }> => b.type === "artifact")
      .map((b) => b.id);
  }

  /** Check whether a line is a standalone artifact tag (for renderers). */
  static isArtifactTag(line: string): string | null {
    const m = line.trim().match(ARTIFACT_TAG_STRICT_RE);
    return m ? (m[1] as string) : null;
  }
}
