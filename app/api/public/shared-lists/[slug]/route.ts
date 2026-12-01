import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import SharedList from "@/models/SharedList";

export const dynamic = "force-dynamic";

const MAX_ROWS = 250;
const MAX_CELL_LENGTH = 1000;
const SLUG_PATTERN = /^[a-f\d]{32}$/i;
const ROW_ID_PATTERN = /^[a-f\d-]{36}$/i;

type PublicSharedList = {
  title: string;
  description: string;
  category: "event" | "project";
  maxSlots?: number;
  fields: { key: string; label: string; required: boolean }[];
  rows: { id: string; values: Record<string, string> }[];
};

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function validateSlug(slug: string) {
  return SLUG_PATTERN.test(slug);
}

function cleanValues(
  input: unknown,
  fields: { key: string }[]
): Record<string, string> | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const values: Record<string, string> = {};
  const allowed = new Set(fields.map((field) => field.key));
  for (const [key, value] of Object.entries(input)) {
    if (!allowed.has(key) || typeof value !== "string" || value.length > MAX_CELL_LENGTH) return null;
    values[key] = value;
  }
  return values;
}

export async function GET(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  if (!validateSlug(params.slug)) return errorResponse("This list link is invalid.", 404);

  try {
    await connectToDatabase();
    const list = await SharedList.findOne({ slug: params.slug })
      .select("title description category maxSlots fields rows")
      .lean<PublicSharedList>();
    if (!list) return errorResponse("This shared list could not be found.", 404);
    return NextResponse.json(
      {
        list: {
          title: list.title,
          description: list.description,
          category: list.category,
          maxSlots: list.maxSlots || MAX_ROWS,
          fields: list.fields,
          rows: list.rows,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Could not load public shared list:", error);
    return errorResponse("Could not load this shared list.", 500);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  if (!validateSlug(params.slug)) return errorResponse("This list link is invalid.", 404);

  try {
    const body = await request.json();
    const rowId = typeof body.rowId === "string" ? body.rowId : "";
    if (!ROW_ID_PATTERN.test(rowId)) return errorResponse("The new row is invalid.", 400);

    await connectToDatabase();
    const list = await SharedList.findOne({ slug: params.slug }).select("fields rows maxSlots");
    if (!list) return errorResponse("This shared list could not be found.", 404);
    const values = cleanValues(body.values, list.fields);
    if (!values) return errorResponse("One or more cell values are invalid.", 400);

    const existingRow = list.rows.find((row: any) => row.id === rowId);
    if (existingRow) {
      const updates = Object.fromEntries(
        Object.entries(values).map(([key, value]) => [`rows.$[row].values.${key}`, value])
      );
      const updatedList = await SharedList.findOneAndUpdate(
        { slug: params.slug, "rows.id": rowId },
        { $set: updates },
        { new: true, arrayFilters: [{ "row.id": rowId }] }
      ).select("rows");
      const row = updatedList?.rows.find((entry: any) => entry.id === rowId);
      return NextResponse.json({ row });
    }
    const maxSlots = Number(list.maxSlots) || MAX_ROWS;
    if (list.rows.length >= maxSlots) {
      return errorResponse("All registration slots for this list are full.", 409);
    }

    const updatedList = await SharedList.findOneAndUpdate(
      {
        slug: params.slug,
        "rows.id": { $ne: rowId },
        $expr: {
          $lt: [
            { $size: { $ifNull: ["$rows", []] } },
            { $ifNull: ["$maxSlots", MAX_ROWS] },
          ],
        },
      },
      { $push: { rows: { id: rowId, values } } },
      { new: true }
    ).select("rows");
    const row =
      updatedList?.rows.find((entry: any) => entry.id === rowId) ||
      (await SharedList.findOne({ slug: params.slug, "rows.id": rowId }).select("rows"))?.rows.find(
        (entry: any) => entry.id === rowId
      );
    if (!row) {
      const currentList = await SharedList.findOne({ slug: params.slug }).select("rows maxSlots");
      if (currentList && currentList.rows.length >= (Number(currentList.maxSlots) || MAX_ROWS)) {
        return errorResponse("All registration slots for this list are full.", 409);
      }
      return errorResponse("Could not save this row. Please try again.", 500);
    }
    return NextResponse.json({ row }, { status: 201 });
  } catch (error) {
    console.error("Could not create public shared-list row:", error);
    return errorResponse("Could not save this row.", 500);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  if (!validateSlug(params.slug)) return errorResponse("This list link is invalid.", 404);

  try {
    const body = await request.json();
    const rowId = typeof body.rowId === "string" ? body.rowId : "";
    const fieldKey = typeof body.fieldKey === "string" ? body.fieldKey : "";
    const value = body.value;
    if (!ROW_ID_PATTERN.test(rowId) || typeof value !== "string" || value.length > MAX_CELL_LENGTH) {
      return errorResponse("The cell value is invalid.", 400);
    }

    await connectToDatabase();
    const list = await SharedList.findOne({ slug: params.slug }).select("fields");
    if (!list) return errorResponse("This shared list could not be found.", 404);
    if (!list.fields.some((field: any) => field.key === fieldKey)) {
      return errorResponse("This field is not part of the list.", 400);
    }

    const updated = await SharedList.updateOne(
      { slug: params.slug, "rows.id": rowId },
      { $set: { [`rows.$[row].values.${fieldKey}`]: value } },
      { arrayFilters: [{ "row.id": rowId }] }
    );
    if (!updated.matchedCount) return errorResponse("This row no longer exists.", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Could not autosave public shared-list cell:", error);
    return errorResponse("Could not save this change. Please retry.", 500);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  if (!validateSlug(params.slug)) return errorResponse("This list link is invalid.", 404);

  try {
    const rowId = new URL(request.url).searchParams.get("rowId") || "";
    if (!ROW_ID_PATTERN.test(rowId)) return errorResponse("The row is invalid.", 400);
    await connectToDatabase();
    const updated = await SharedList.updateOne(
      { slug: params.slug },
      { $pull: { rows: { id: rowId } } }
    );
    if (!updated.matchedCount) return errorResponse("This shared list could not be found.", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Could not delete public shared-list row:", error);
    return errorResponse("Could not delete this row.", 500);
  }
}
