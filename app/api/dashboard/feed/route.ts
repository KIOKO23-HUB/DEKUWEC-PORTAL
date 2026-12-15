import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDatabase } from "@/lib/mongodb";
import CommunitySnap from "@/models/CommunitySnap";
import EventItem from "@/models/EventItem";
import NatureSnap from "@/models/NatureSnap";
import { activeSnapFilter } from "@/lib/snaps";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectToDatabase();
    const [community, official, events, eventCount] = await Promise.all([
      CommunitySnap.aggregate([
        { $match: activeSnapFilter() },
        { $sort: { createdAt: -1 } },
        { $limit: 8 },
        {
          $project: {
            imageUrl: 1,
            videoUrl: 1,
            mediaType: 1,
            musicTrackId: 1,
            musicTitle: 1,
            musicArtist: 1,
            musicAudioUrl: 1,
            musicTrackUrl: 1,
            musicLicenseUrl: 1,
            kind: 1,
            expiresAt: 1,
            eventId: 1,
            eventTitle: 1,
            caption: 1,
            fullName: 1,
            userProfilePic: 1,
            clerkId: 1,
            createdAt: 1,
            likes: { $slice: [{ $ifNull: ["$likes", []] }, -40] },
            likesCount: { $size: { $ifNull: ["$likes", []] } },
            currentUserLiked: { $in: [userId, { $ifNull: ["$likes", []] }] },
            reposts: { $slice: [{ $ifNull: ["$reposts", []] }, -40] },
            repostsCount: { $size: { $ifNull: ["$reposts", []] } },
            currentUserReposted: { $in: [userId, { $ifNull: ["$reposts", []] }] },
            comments: { $slice: [{ $ifNull: ["$comments", []] }, -10] },
            commentsCount: { $size: { $ifNull: ["$comments", []] } },
          },
        },
      ]),
      NatureSnap.find({})
        .select("imageUrl title description photographer type createdAt")
        .sort({ createdAt: -1 })
        .limit(3)
        .lean(),
      EventItem.aggregate([
        { $match: { category: "upcoming" } },
        { $sort: { createdAt: -1 } },
        { $limit: 3 },
        {
          $project: {
            title: 1,
            date: 1,
            location: 1,
            imageUrl: 1,
            media: { $slice: [{ $ifNull: ["$media", []] }, 3] },
            likes: { $slice: [{ $ifNull: ["$likes", []] }, -40] },
            likesCount: { $size: { $ifNull: ["$likes", []] } },
            currentUserLiked: { $in: [userId, { $ifNull: ["$likes", []] }] },
            reposts: { $slice: [{ $ifNull: ["$reposts", []] }, -40] },
            repostsCount: { $size: { $ifNull: ["$reposts", []] } },
            currentUserReposted: { $in: [userId, { $ifNull: ["$reposts", []] }] },
            comments: { $slice: [{ $ifNull: ["$comments", []] }, -10] },
            commentsCount: { $size: { $ifNull: ["$comments", []] } },
          },
        },
      ]),
      EventItem.countDocuments({ category: "upcoming" }),
    ]);

    return NextResponse.json({ community, official, events, eventCount });
  } catch (error) {
    console.error("Dashboard feed request failed:", error);
    return NextResponse.json({ error: "Could not load the dashboard feed." }, { status: 500 });
  }
}
