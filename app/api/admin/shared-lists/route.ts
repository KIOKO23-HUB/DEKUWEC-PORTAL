import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/adminAuth";
import { connectToDatabase } from "@/lib/mongodb";
import SharedList from "@/models/SharedList";

export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ error: "Admin authentication is required." }, { status: 401 });
}

export async function GET(request: NextRequest) {
  if (!isAdminRequest(request)) return unauthorized();

  try {
    await connectToDatabase();
    const lists = await SharedList.find({})
      .select("slug title category fields rows maxSlots createdAt")
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json({
      lists: lists.map((list: any) => ({
        slug: list.slug,
        title: list.title,
        category: list.category,
        fields: list.fields,
        rowCount: list.rows?.length || 0,
        maxSlots: list.maxSlots || 250,
        createdAt: list.createdAt,
      })),
    });
  } catch (error) {
    console.error("Could not load shared lists:", error);
    return NextResponse.json({ error: "Could not load shared lists." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!isAdminRequest(request)) return unauthorized();

  try {
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const category = body.category;
    const maxSlots = Number(body.maxSlots);
    const submittedFields = Array.isArray(body.fields) ? body.fields : [];

    if (!title || title.length > 120) {
      return NextResponse.json({ error: "Enter a list title of 1 to 120 characters." }, { status: 400 });
    }
    if (description.length > 2000) {
      return NextResponse.json({ error: "Instructions must be 2,000 characters or fewer." }, { status: 400 });
    }
    if (category !== "event" && category !== "project") {
      return NextResponse.json({ error: "Choose whether this list is for an event or project." }, { status: 400 });
    }
    if (!Number.isInteger(maxSlots) || maxSlots < 1 || maxSlots > 250) {
      return NextResponse.json({ error: "Choose between 1 and 250 registration slots." }, { status: 400 });
    }
    if (submittedFields.length < 1 || submittedFields.length > 40) {
      return NextResponse.json({ error: "Add between 1 and 40 fields to the list." }, { status: 400 });
    }

    const labels = new Set<string>();
    const fields = submittedFields.map((field: any) => {
      const label = typeof field.label === "string" ? field.label.trim() : "";
      const normalizedLabel = label.toLocaleLowerCase();
      if (!label || label.length > 80 || labels.has(normalizedLabel)) {
        throw new Error("Field names must be unique and between 1 and 80 characters.");
      }
      labels.add(normalizedLabel);
      return {
        key: `field_${randomBytes(8).toString("hex")}`,
        label,
        required: field.required === true,
      };
    });

    await connectToDatabase();
    const list = await SharedList.create({
      slug: randomBytes(16).toString("hex"),
      title,
      description,
      category,
      maxSlots,
      fields,
    });

    return NextResponse.json(
      {
        list: {
          slug: list.slug,
          title: list.title,
          category: list.category,
          fields: list.fields,
          rowCount: 0,
          maxSlots: list.maxSlots,
          createdAt: list.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Field names")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Could not create shared list:", error);
    return NextResponse.json({ error: "Could not create the shared list." }, { status: 500 });
  }
}
