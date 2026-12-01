import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/adminAuth";
import { connectToDatabase } from "@/lib/mongodb";
import SharedList from "@/models/SharedList";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "Admin authentication is required." }, { status: 401 });
  }

  try {
    await connectToDatabase();
    const deleted = await SharedList.findOneAndDelete({ slug: params.slug });
    if (!deleted) return NextResponse.json({ error: "Shared list not found." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Could not delete shared list:", error);
    return NextResponse.json({ error: "Could not delete the shared list." }, { status: 500 });
  }
}
