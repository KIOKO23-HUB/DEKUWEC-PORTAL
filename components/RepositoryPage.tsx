"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { Award, Download, FileText, Search, Share2, ExternalLink, Loader2 } from "lucide-react";
import PublicPageShell from "@/components/PublicPageShell";
import { fetchClientData, readClientData } from "@/lib/clientDataCache";

 type RepositoryDocument = {
  _id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  fileUrl: string;
  fileName: string;
  fileType: string;
  coverUrl: string;
};

type CertificateTemplate = {
  _id?: string;
  slug: string;
  title: string;
  description: string;
  kind: "membership" | "event";
  templateUrl: string;
  names?: string[];
  placement: { x: number; y: number; size: number; color: string; align: "left" | "center" | "right" };
};

function pdfCover(url: string) {
  if (!url.includes("res.cloudinary.com") || !url.includes("/upload/")) return "";
  return url.replace("/upload/", "/upload/pg_1,f_jpg,w_900,q_auto,dpr_auto/");
}

export default function RepositoryPage({ memberView = false }: { memberView?: boolean }) {
  const { user, isLoaded } = useUser();
  const [documents, setDocuments] = useState<RepositoryDocument[]>([]);
  const [certificates, setCertificates] = useState<CertificateTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [certificateQuery, setCertificateQuery] = useState("");
  const [selectedName, setSelectedName] = useState("");
  const [memberName, setMemberName] = useState("");
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    const cacheKey = "public:repository";
    const cached = readClientData<{ documents?: RepositoryDocument[]; certificates?: CertificateTemplate[] }>(cacheKey);
    if (cached) {
      setDocuments(cached.documents || []);
      setCertificates(cached.certificates || []);
      setLoading(false);
    }
    fetchClientData<{ documents?: RepositoryDocument[]; certificates?: CertificateTemplate[] }>(
      cacheKey,
      "/api/public/repository",
      "default",
    )
      .then((data) => {
        setDocuments(data.documents || []);
        setCertificates(data.certificates || []);
      })
      .catch((error) => console.error("Could not load repository:", error))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    if (!user) return;
    fetch("/api/member", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        const name = data.member?.displayName || data.member?.fullName || user.fullName || "";
        setMemberName(name);
        setSelectedName(name);
      })
      .catch(() => setMemberName(user.fullName || ""));
  }, [isLoaded, user]);

  const filteredDocuments = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return documents;
    return documents.filter((item) =>
      `${item.title} ${item.description} ${item.category}`.toLowerCase().includes(needle)
    );
  }, [documents, query]);

  const share = async (item: RepositoryDocument) => {
    const url = `${window.location.origin}/repository/${item.slug}`;
    if (navigator.share) {
      await navigator.share({ title: item.title, text: item.description, url }).catch(() => undefined);
    } else {
      await navigator.clipboard.writeText(url);
      alert("Document link copied.");
    }
  };

  const downloadCertificate = async (template: CertificateTemplate) => {
    const name = template.kind === "membership" ? memberName : selectedName;
    if (!name.trim()) {
      alert(template.kind === "membership" ? "Sign in and update your profile name first." : "Search and select a name first.");
      return;
    }
    setRendering(true);
    try {
      const image = new Image();
      image.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("Could not load the certificate template."));
        image.src = template.templateUrl;
      });
      const maxWidth = 2400;
      const scale = Math.min(1, maxWidth / image.naturalWidth);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable in this browser.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const placement = template.placement;
      context.font = `700 ${Math.max(18, (placement.size / 100) * canvas.width)}px Arial, Helvetica, sans-serif`;
      context.fillStyle = placement.color || "#064e3b";
      context.textAlign = placement.align || "center";
      context.textBaseline = "middle";
      context.fillText(name.trim(), (placement.x / 100) * canvas.width, (placement.y / 100) * canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png", 1));
      if (!blob) throw new Error("Could not create the certificate.");
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = `${template.title}-${name.trim().replace(/[^a-z0-9]+/gi, "-")}.png`;
      anchor.click();
      URL.revokeObjectURL(href);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Could not download the certificate.");
    } finally {
      setRendering(false);
    }
  };

  const content = (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-700">Official collection</p>
          <h1 className="mt-1 text-3xl font-black text-emerald-950">DEKUWEC Repository</h1>
          <p className="mt-2 max-w-2xl text-sm text-gray-600">Constitutions, proposals, reports and official certificates.</p>
        </div>
        <label className="flex min-w-64 items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2.5 shadow-sm">
          <Search className="h-4 w-4 text-emerald-700" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search documents" className="w-full outline-none text-sm" />
        </label>
      </header>

      {loading ? (
        <div className="flex min-h-52 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-emerald-700" /></div>
      ) : (
        <>
          <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredDocuments.map((item) => {
              const cover = item.coverUrl || (item.fileType.includes("pdf") ? pdfCover(item.fileUrl) : item.fileUrl);
              const isImage = item.fileType.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(item.fileUrl);
              return (
                <article key={item._id} className="overflow-hidden rounded-lg border border-emerald-100 bg-white shadow-sm">
                  <Link href={`/repository/${item.slug}`} className="block aspect-[4/3] overflow-hidden bg-emerald-50">
                    {cover && (isImage || item.fileType.includes("pdf") || item.coverUrl) ? (
                      <img src={cover} alt="" className="h-full w-full object-cover transition duration-300 hover:scale-[1.02]" />
                    ) : (
                      <div className="flex h-full items-center justify-center"><FileText className="h-14 w-14 text-emerald-300" /></div>
                    )}
                  </Link>
                  <div className="space-y-3 p-4">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">{item.category}</p>
                      <h2 className="mt-1 line-clamp-2 text-base font-black text-emerald-950">{item.title}</h2>
                    </div>
                    <p className="line-clamp-3 min-h-10 text-xs leading-relaxed text-gray-600">{item.description || "Official DEKUWEC document."}</p>
                    <div className="flex gap-2">
                      <Link href={`/repository/${item.slug}`} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-2 text-xs font-bold text-white"><ExternalLink className="h-3.5 w-3.5" /> View</Link>
                      <a href={item.fileUrl} download={item.fileName} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center rounded-lg border border-emerald-200 px-3 text-emerald-800" title="Download"><Download className="h-4 w-4" /></a>
                      <button onClick={() => void share(item)} className="inline-flex items-center justify-center rounded-lg border border-emerald-200 px-3 text-emerald-800" title="Share"><Share2 className="h-4 w-4" /></button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          {filteredDocuments.length === 0 && <div className="rounded-lg border border-dashed border-emerald-200 py-12 text-center text-sm text-gray-500">No documents found.</div>}

          <section className="space-y-4 border-t border-emerald-100 pt-8">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-700">Personalized</p>
              <h2 className="mt-1 text-2xl font-black text-emerald-950">Certificates</h2>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {certificates.map((template) => {
                const matchedNames = template.kind === "event"
                  ? (template.names || []).filter((name) => name.toLowerCase().includes(certificateQuery.trim().toLowerCase()))
                  : [];
                return (
                  <article key={template.slug} className="rounded-lg border border-emerald-100 bg-white p-4 shadow-sm">
                    <div className="flex gap-4">
                      <img src={template.templateUrl} alt="" className="h-24 w-32 rounded-md object-cover ring-1 ring-emerald-100" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">{template.kind} certificate</p>
                        <h3 className="mt-1 font-black text-emerald-950">{template.title}</h3>
                        <p className="mt-1 line-clamp-2 text-xs text-gray-600">{template.description}</p>
                      </div>
                    </div>
                    {template.kind === "event" && (
                      <div className="mt-4 space-y-2">
                        <label className="flex items-center gap-2 rounded-lg border border-emerald-200 px-3 py-2"><Search className="h-4 w-4 text-emerald-700" /><input value={certificateQuery} onChange={(event) => { setCertificateQuery(event.target.value); setSelectedName(""); }} placeholder="Search your name" className="w-full text-sm outline-none" /></label>
                        {certificateQuery && (
                          <div className="max-h-32 overflow-y-auto rounded-lg border border-emerald-100">
                            {matchedNames.slice(0, 20).map((name) => (
                              <button key={name} onClick={() => { setSelectedName(name); setCertificateQuery(name); }} className={`block w-full px-3 py-2 text-left text-xs ${selectedName === name ? "bg-emerald-100 font-bold text-emerald-950" : "hover:bg-emerald-50"}`}>{name}</button>
                            ))}
                            {matchedNames.length === 0 && <p className="p-3 text-xs text-gray-500">No matching name found.</p>}
                          </div>
                        )}
                      </div>
                    )}
                    {template.kind === "membership" && !memberName && <p className="mt-3 text-xs font-bold text-amber-700">Sign in to personalize this certificate.</p>}
                    <button disabled={rendering || (template.kind === "event" && !selectedName)} onClick={() => void downloadCertificate(template)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-900 px-4 py-2.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"><Award className="h-4 w-4" /> Download certificate</button>
                  </article>
                );
              })}
              {certificates.length === 0 && <p className="text-sm text-gray-500">No certificates have been shared yet.</p>}
            </div>
          </section>
        </>
      )}
    </div>
  );

  if (memberView) return <div className="mx-auto max-w-6xl p-4 sm:p-7 lg:p-9">{content}</div>;
  return <PublicPageShell active={undefined}>{content}</PublicPageShell>;
}
