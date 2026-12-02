import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import CommunitySnap from "@/models/CommunitySnap";
import NatureSnap from "@/models/NatureSnap";
import SavedSnap from "@/models/SavedSnap";

export const dynamic = "force-dynamic";

type SnapSource = "official" | "community";

function isSnapSource(value: unknown): value is SnapSource {
  return value === "official" || value === "community";
}

export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Sign in to view saved snaps." }, { status: 401 });

    await connectToDatabase();
    const saved = await SavedSnap.find({ clerkId: userId }).sort({ savedAt: -1 }).lean();
    const [official, community] = await Promise.all([
      NatureSnap.find({ _id: { $in: saved.filter((entry: any) => entry.source === "official").map((entry: any) => entry.snapId) } })
        .select("imageUrl videoUrl mediaType title caption description photographer fullName type createdAt")
        .lean(),
      CommunitySnap.find({ _id: { $in: saved.filter((entry: any) => entry.source === "community").map((entry: any) => entry.snapId) } })
        .select("imageUrl videoUrl mediaType caption fullName userProfilePic kind expiresAt eventTitle createdAt")
        .lean(),
    ]);

    const snapsByKey = new Map<string, unknown>();
    official.forEach((snap: any) => snapsByKey.set(`official:${snap._id}`, snap));
    community.forEach((snap: any) => snapsByKey.set(`community:${snap._id}`, snap));
    const savedSnaps = saved.flatMap((entry: any) => {
      const snap = snapsByKey.get(`${entry.source}:${entry.snapId}`);
      return snap ? [{ snapId: entry.snapId, source: entry.source, savedAt: entry.savedAt, snap }] : [];
    });

    return NextResponse.json({ savedSnaps }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load saved snaps:", error);
    return NextResponse.json({ error: "Could not load saved snaps." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Sign in to save snaps." }, { status: 401 });

    const body = await request.json();
    const snapId = typeof body.snapId === "string" ? body.snapId : "";
    const source = body.source;
    if (!/^[a-f\d]{24}$/i.test(snapId) || !isSnapSource(source)) {
      return NextResponse.json({ error: "This snap cannot be saved." }, { status: 400 });
    }

    await connectToDatabase();
    const snapExists =
      source === "official"
        ? await NatureSnap.exists({ _id: snapId })
        : await CommunitySnap.exists({ _id: snapId });
    if (!snapExists) return NextResponse.json({ error: "This snap is no longer available." }, { status: 404 });

    await SavedSnap.updateOne(
      { clerkId: userId, source, snapId },
      { $setOnInsert: { clerkId: userId, source, snapId, savedAt: new Date() } },
      { upsert: true }
    );
    return NextResponse.json({ success: true, saved: true });
  } catch (error) {
    console.error("Could not save snap:", error);
    return NextResponse.json({ error: "Could not save this snap." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Sign in to manage saved snaps." }, { status: 401 });

    const body = await request.json();
    const snapId = typeof body.snapId === "string" ? body.snapId : "";
    const source = body.source;
    if (!/^[a-f\d]{24}$/i.test(snapId) || !isSnapSource(source)) {
      return NextResponse.json({ error: "This saved snap is invalid." }, { status: 400 });
    }

    await connectToDatabase();
    await SavedSnap.deleteOne({ clerkId: userId, source, snapId });
    return NextResponse.json({ success: true, saved: false });
  } catch (error) {
    console.error("Could not remove saved snap:", error);
    return NextResponse.json({ error: "Could not remove this saved snap." }, { status: 500 });
  }
}
