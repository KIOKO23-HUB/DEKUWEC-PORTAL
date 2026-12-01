import type { Metadata } from "next";
import { connectToDatabase } from "@/lib/mongodb";
import { videoPoster } from "@/lib/video";
import EventItem from "@/models/EventItem";
import EventsClient from "./EventsClient";

export const dynamic = "force-dynamic";

type EventMedia = { url?: string; type?: string; kind?: string };
type EventPreview = {
  title?: string;
  description?: string;
  imageUrl?: string;
  media?: EventMedia[];
};

function eventPreviewImage(event: EventPreview): string | undefined {
  const media = Array.isArray(event.media) ? event.media : [];
  const candidates = [
    { url: event.imageUrl, type: "" },
    ...media.map((entry) => ({
      url: entry.url,
      type: String(entry.type || entry.kind || "").toLowerCase(),
    })),
  ].filter((entry): entry is { url: string; type: string } => Boolean(entry.url));

  const image = candidates.find(
    ({ url, type }) => !type.includes("video") && !url.includes("/video/upload/")
  );
  if (image) return image.url;

  const video = candidates.find(
    ({ url, type }) => type.includes("video") || url.includes("/video/upload/")
  );
  return video ? videoPoster(video.url) || undefined : undefined;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined };
}): Promise<Metadata> {
  const title = "Upcoming Events | DEKUWEC";
  const description =
    "Register and pay for Dedan Kimathi Wildlife & Environmental Club events via M-Pesa. No portal account needed.";

  let image = "/dekut-aerial.jpg";
  let pageTitle = title;
  let pageDescription = description;
  const eventId = Array.isArray(searchParams.event) ? searchParams.event[0] : searchParams.event;
  try {
    await connectToDatabase();
    const query: Record<string, unknown> = { category: "upcoming" };
    if (eventId && /^[a-f\d]{24}$/i.test(eventId)) {
      query._id = eventId;
    } else {
      query.$or = [
        { imageUrl: { $nin: [null, ""] } },
        { media: { $elemMatch: { url: { $nin: [null, ""] } } } },
      ];
    }
    const latest = await EventItem.findOne(query)
      .sort({ createdAt: -1 })
      .lean<EventPreview>();
    const previewImage = latest ? eventPreviewImage(latest) : undefined;
    if (latest && previewImage) {
      image = previewImage;
      pageTitle = `${latest.title || "Upcoming Event"} | DEKUWEC`;
      pageDescription = latest.description || description;
    }
  } catch {
    // Fall back to the campus image.
  }

  return {
    title: pageTitle,
    description: pageDescription,
    openGraph: { title: pageTitle, description: pageDescription, type: "website", images: [{ url: image, alt: "DEKUWEC event" }] },
    twitter: { card: "summary_large_image", title: pageTitle, description: pageDescription, images: [image] },
  };
}

export default function EventsPage() {
  return <EventsClient />;
}
