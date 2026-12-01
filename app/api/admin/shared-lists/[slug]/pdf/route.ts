import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/adminAuth";
import { connectToDatabase } from "@/lib/mongodb";
import { buildSharedListPdf } from "@/lib/shared-list-pdf";
import SharedList from "@/models/SharedList";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "Admin authentication is required." }, { status: 401 });
  }
  if (!/^[a-f\d]{32}$/i.test(params.slug)) {
    return NextResponse.json({ error: "This list link is invalid." }, { status: 404 });
  }

  try {
    await connectToDatabase();
    const list = await SharedList.findOne({ slug: params.slug })
      .select("title fields rows")
      .lean<{
        title: string;
        fields: { key: string; label: string }[];
        rows: { values: Record<string, string> }[];
      }>();
    if (!list) return NextResponse.json({ error: "Shared list not found." }, { status: 404 });

    const pdf = buildSharedListPdf(list.title, list.fields, list.rows);
    const safeName = list.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "shared-list";
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}-${params.slug.slice(0, 8)}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Could not build shared-list PDF:", error);
    return NextResponse.json({ error: "Could not download this list as a PDF." }, { status: 500 });
  }
}
