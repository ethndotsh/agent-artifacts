"use client";

import { useState } from "react";
import { useArtifactPage, type ArtifactComponentProps } from "agent-artifacts/react";

const pageSize = 5;

export function RevenueTable({ id, meta }: ArtifactComponentProps) {
  const [offset, setOffset] = useState(0);
  const { data, loading, error } = useArtifactPage(id, {
    offset,
    limit: pageSize,
    fetch: async (artifactId, nextOffset, limit) => {
      const response = await fetch(
        `/api/artifacts/${artifactId}/page?offset=${nextOffset}&limit=${limit}`,
      );
      if (!response.ok) throw new Error(await response.text());
      return response.json();
    },
  });

  if (error) return <p role="alert">Could not load artifact: {error.message}</p>;
  if (!data) return <p>Loading artifact...</p>;

  const canPageBack = offset > 0;
  const canPageForward = offset + pageSize < data.totalRows;

  return (
    <section style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16 }}>
      <h2>{String(meta?.title ?? "Revenue report")}</h2>
      <p>
        Showing {data.rows.length} of {data.totalRows} rows
        {loading ? " (refreshing...)" : ""}.
      </p>
      <table>
        <thead>
          <tr>
            {data.columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => (
            <tr key={String(row.id)}>
              {data.columns.map((column) => (
                <td key={column}>{String(row[column] ?? "")}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button disabled={!canPageBack} onClick={() => setOffset(offset - pageSize)}>
          Previous
        </button>
        <button disabled={!canPageForward} onClick={() => setOffset(offset + pageSize)}>
          Next
        </button>
      </div>
    </section>
  );
}
