import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import RepositoryDocument from "@/models/RepositoryDocument";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: { slug: string } }) {
  try {
    await connectToDatabase();
    const document = await RepositoryDocument.findOne({ slug: context.params.slug, published: true }).lean();
    if (!document) return NextResponse.json({ error: "Document not found." }, { status: 404 });
    return NextResponse.json({ document });
  } catch (error) {
    console.error("Repository document fetch failed:", error);
    return NextResponse.json({ error: "Could not load this document." }, { status: 500 });
  }
}
