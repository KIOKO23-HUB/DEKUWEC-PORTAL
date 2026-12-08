import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { isAdminRequest } from "@/lib/adminAuth";
import { connectToDatabase } from "@/lib/mongodb";
import RepositoryDocument from "@/models/RepositoryDocument";
import CertificateTemplate from "@/models/CertificateTemplate";

function unauthorized() {
  return NextResponse.json({ error: "Admin authentication is required." }, { status: 401 });
}

export async function GET(request: NextRequest) {
  if (!isAdminRequest(request)) return unauthorized();
  try {
    await connectToDatabase();
    const [documents, certificates] = await Promise.all([
      RepositoryDocument.find({}).sort({ createdAt: -1 }).lean(),
      CertificateTemplate.find({}).sort({ createdAt: -1 }).lean(),
    ]);
    return NextResponse.json({ documents, certificates });
  } catch (error) {
    console.error("Admin repository fetch failed:", error);
    return NextResponse.json({ error: "Could not load repository records." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!isAdminRequest(request)) return unauthorized();
  try {
    const body = await request.json();
    await connectToDatabase();

    if (body.type === "document") {
      const title = String(body.title || "").trim();
      const fileUrl = String(body.fileUrl || "").trim();
      if (!title || !fileUrl) return NextResponse.json({ error: "A title and file are required." }, { status: 400 });
      const document = await RepositoryDocument.create({
        slug: randomBytes(10).toString("hex"),
        title,
        description: String(body.description || "").trim(),
        category: body.category || "other",
        fileUrl,
        fileName: String(body.fileName || "Document").trim(),
        fileType: String(body.fileType || "application/octet-stream"),
        coverUrl: String(body.coverUrl || "").trim(),
        published: body.published !== false,
      });
      return NextResponse.json({ document }, { status: 201 });
    }

    if (body.type === "certificate") {
      const title = String(body.title || "").trim();
      const templateUrl = String(body.templateUrl || "").trim();
      if (!title || !templateUrl) return NextResponse.json({ error: "A title and certificate template image are required." }, { status: 400 });
      const names = Array.isArray(body.names)
        ? body.names.map((name: unknown) => String(name).trim()).filter(Boolean)
        : String(body.names || "").split(/\r?\n|,/).map((name) => name.trim()).filter(Boolean);
      const placement = body.placement && typeof body.placement === "object" ? body.placement : {};
      const certificate = await CertificateTemplate.create({
        slug: randomBytes(10).toString("hex"),
        title,
        description: String(body.description || "").trim(),
        kind: body.kind === "membership" ? "membership" : "event",
        templateUrl,
        names,
        placement: {
          x: Number(placement.x ?? 50),
          y: Number(placement.y ?? 62),
          size: Number(placement.size ?? 6),
          color: String(placement.color || "#064e3b"),
          align: ["left", "center", "right"].includes(placement.align) ? placement.align : "center",
        },
        active: body.active !== false,
      });
      return NextResponse.json({ certificate }, { status: 201 });
    }

    return NextResponse.json({ error: "Unknown repository item type." }, { status: 400 });
  } catch (error) {
    console.error("Admin repository create failed:", error);
    return NextResponse.json({ error: "Could not save the repository item." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  if (!isAdminRequest(request)) return unauthorized();
  try {
    const body = await request.json();
    await connectToDatabase();
    if (body.type === "document") {
      await RepositoryDocument.findByIdAndUpdate(body.id, { $set: body.patch || {} });
    } else if (body.type === "certificate") {
      await CertificateTemplate.findByIdAndUpdate(body.id, { $set: body.patch || {} });
    } else {
      return NextResponse.json({ error: "Unknown repository item type." }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: "Could not update the repository item." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!isAdminRequest(request)) return unauthorized();
  try {
    const { id, type } = await request.json();
    await connectToDatabase();
    if (type === "document") await RepositoryDocument.findByIdAndDelete(id);
    else if (type === "certificate") await CertificateTemplate.findByIdAndDelete(id);
    else return NextResponse.json({ error: "Unknown repository item type." }, { status: 400 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: "Could not delete the repository item." }, { status: 500 });
  }
}
