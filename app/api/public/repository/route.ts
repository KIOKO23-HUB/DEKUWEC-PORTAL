import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import RepositoryDocument from "@/models/RepositoryDocument";
import CertificateTemplate from "@/models/CertificateTemplate";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await connectToDatabase();
    const [documents, certificates] = await Promise.all([
      RepositoryDocument.find({ published: true }).select("-__v").sort({ createdAt: -1 }).lean(),
      CertificateTemplate.find({ active: true }).select("slug title description kind templateUrl placement names createdAt").sort({ createdAt: -1 }).lean(),
    ]);
    return NextResponse.json(
      { documents, certificates },
      { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=120" } },
    );
  } catch (error) {
    console.error("Repository fetch failed:", error);
    return NextResponse.json({ error: "Could not load the repository." }, { status: 500 });
  }
}
