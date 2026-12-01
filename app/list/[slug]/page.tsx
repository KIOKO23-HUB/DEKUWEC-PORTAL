import type { Metadata } from "next";
import SharedListPage from "@/components/SharedListPage";
import { connectToDatabase } from "@/lib/mongodb";
import SharedList from "@/models/SharedList";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const fallbackDescription =
    "Collaborative event and project sign-up list from the Dedan Kimathi Wildlife & Environmental Club.";
  try {
    await connectToDatabase();
    const list = await SharedList.findOne({ slug: params.slug })
      .select("title description")
      .lean<{ title: string; description: string }>();
    if (list) {
      const description = list.description || fallbackDescription;
      return {
        title: `${list.title} | DEKUWEC`,
        description,
        openGraph: {
          title: list.title,
          description,
          type: "website",
          images: [{ url: "/icon-512.png", width: 512, height: 512, alt: "DEKUWEC" }],
        },
        twitter: {
          card: "summary_large_image",
          title: list.title,
          description,
          images: ["/icon-512.png"],
        },
      };
    }
  } catch (error) {
    console.error("Could not load shared-list page metadata:", error);
  }
  return { title: "Shared Sign-up List | DEKUWEC", description: fallbackDescription };
}

export default function SharedListRoute({ params }: { params: { slug: string } }) {
  return <SharedListPage slug={params.slug} />;
}
