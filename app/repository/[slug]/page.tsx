"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Loader2, Share2 } from "lucide-react";
import PublicPageShell from "@/components/PublicPageShell";

export default function RepositoryDocumentPage({ params }: { params: { slug: string } }) {
  const [document, setDocument] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/public/repository/${params.slug}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Document not found.");
        setDocument(data.document);
      })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Document not found."))
      .finally(() => setLoading(false));
  }, [params.slug]);

  const share = async () => {
    const url = window.location.href;
    if (navigator.share) await navigator.share({ title: document?.title, text: document?.description, url }).catch(() => undefined);
    else {
      await navigator.clipboard.writeText(url);
      alert("Document link copied.");
    }
  };

  return (
    <PublicPageShell>
      <div className="space-y-6">
        <Link href="/repository" className="inline-flex items-center gap-2 text-sm font-bold text-emerald-800"><ArrowLeft className="h-4 w-4" /> All documents</Link>
        {loading ? (
          <div className="flex min-h-80 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-emerald-700" /></div>
        ) : error ? (
          <div className="rounded-lg border border-rose-200 bg-white p-8 text-center text-sm text-rose-700">{error}</div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
            <article className="overflow-hidden rounded-lg border border-emerald-100 bg-white shadow-sm">
              {document.fileType?.includes("pdf") || /\.pdf$/i.test(document.fileUrl) ? (
                <iframe src={`${document.fileUrl}#toolbar=1&navpanes=0`} title={document.title} className="h-[70vh] w-full bg-gray-100" />
              ) : document.fileType?.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(document.fileUrl) ? (
                <img src={document.fileUrl} alt={document.title} className="max-h-[75vh] w-full object-contain bg-gray-50" />
              ) : (
                <div className="flex min-h-96 flex-col items-center justify-center gap-4 bg-emerald-50/60 p-8 text-center">
                  <p className="text-sm font-bold text-emerald-950">This format opens in a new tab or downloads directly.</p>
                  <a href={document.fileUrl} target="_blank" rel="noreferrer" className="rounded-lg bg-emerald-800 px-5 py-3 text-sm font-bold text-white">Open document</a>
                </div>
              )}
            </article>
            <aside className="h-fit space-y-4 rounded-lg border border-emerald-100 bg-white p-5 shadow-sm lg:sticky lg:top-24">
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">{document.category}</p>
              <h1 className="text-xl font-black text-emerald-950">{document.title}</h1>
              <p className="text-sm leading-relaxed text-gray-600">{document.description || "Official DEKUWEC document."}</p>
              <div className="grid gap-2">
                <a href={document.fileUrl} download={document.fileName} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-900 px-4 py-3 text-sm font-bold text-white"><Download className="h-4 w-4" /> Download</a>
                <button onClick={() => void share()} className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-200 px-4 py-3 text-sm font-bold text-emerald-900"><Share2 className="h-4 w-4" /> Share link</button>
              </div>
            </aside>
          </div>
        )}
      </div>
    </PublicPageShell>
  );
}
