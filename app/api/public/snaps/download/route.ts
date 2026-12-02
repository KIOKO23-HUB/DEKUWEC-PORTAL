import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MAX_DOWNLOAD_BYTES = 60 * 1024 * 1024;

export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get("url");
  if (!rawUrl) return NextResponse.json({ error: "A snap media URL is required." }, { status: 400 });

  let mediaUrl: URL;
  try {
    mediaUrl = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "This snap media URL is invalid." }, { status: 400 });
  }

  const isCloudinaryMedia =
    mediaUrl.protocol === "https:" &&
    mediaUrl.hostname === "res.cloudinary.com" &&
    /^\/[^/]+\/(?:image|video)\/upload\//.test(mediaUrl.pathname);
  if (!isCloudinaryMedia) {
    return NextResponse.json({ error: "Downloads are available for hosted snap media only." }, { status: 400 });
  }

  try {
    const upstream = await fetch(mediaUrl, { cache: "no-store", redirect: "error" });
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: "Could not fetch this snap for download." }, { status: 502 });
    }

    const contentType = upstream.headers.get("content-type") || "";
    if (!contentType.startsWith("image/") && !contentType.startsWith("video/")) {
      return NextResponse.json({ error: "The snap media type cannot be downloaded." }, { status: 415 });
    }
    const contentLength = Number(upstream.headers.get("content-length") || 0);
    if (contentLength > MAX_DOWNLOAD_BYTES) {
      return NextResponse.json({ error: "This snap exceeds the 60 MB download limit." }, { status: 413 });
    }

    const requestedName = request.nextUrl.searchParams.get("name") || "dekuwec-snap";
    const safeName = requestedName.replace(/[^a-z0-9_-]/gi, "-").slice(0, 60) || "dekuwec-snap";
    const extension = contentType.split("/")[1]?.split(";")[0]?.replace(/[^a-z0-9]/gi, "") || "bin";
    return new NextResponse(upstream.body, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${safeName}.${extension}"`,
        "Cache-Control": "no-store",
        ...(contentLength ? { "Content-Length": String(contentLength) } : {}),
      },
    });
  } catch (error) {
    console.error("Could not download snap media:", error);
    return NextResponse.json({ error: "Could not download this snap." }, { status: 502 });
  }
}
