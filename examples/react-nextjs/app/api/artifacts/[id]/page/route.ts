import { NextResponse, type NextRequest } from "next/server";
import { fetchArtifactPage } from "../../../../artifacts";

type RouteContext = {
  params: { id: string } | Promise<{ id: string }>;
};

export async function GET(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const offset = Number(searchParams.get("offset") ?? 0);
  const limit = Number(searchParams.get("limit") ?? 25);

  const page = await fetchArtifactPage(id, offset, limit);
  return NextResponse.json(page);
}
