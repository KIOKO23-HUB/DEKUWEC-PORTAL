import type { Metadata } from "next";
import RepositoryPage from "@/components/RepositoryPage";

export const metadata: Metadata = {
  title: "DEKUWEC Repository",
  description: "Official documents and certificates shared by the Dedan Kimathi Wildlife & Environmental Club.",
};

export default function RepositoryRoute() {
  return <RepositoryPage />;
}
