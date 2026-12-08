"use client";

import { useEffect, useState } from "react";
import { Award, Download, FileText, Loader2, Plus, Trash2, UploadCloud } from "lucide-react";
import { uploadImage } from "@/lib/clientUpload";

export default function RepositoryManager() {
  const [documents, setDocuments] = useState<any[]>([]);
  const [certificates, setCertificates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [documentForm, setDocumentForm] = useState({ title: "", description: "", category: "other", fileUrl: "", fileName: "", fileType: "", coverUrl: "", published: true });
  const [certificateForm, setCertificateForm] = useState({ title: "", description: "", kind: "event", templateUrl: "", names: "", x: 50, y: 62, size: 6, color: "#064e3b", align: "center" });

  const load = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/repository", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load the repository.");
      setDocuments(data.documents || []);
      setCertificates(data.certificates || []);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Could not load the repository.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const uploadFile = async (file: File, target: "document" | "cover" | "certificate") => {
    setUploading(true);
    try {
      const url = await uploadImage(file);
      if (target === "document") setDocumentForm((current) => ({ ...current, fileUrl: url, fileName: file.name, fileType: file.type || "application/octet-stream" }));
      if (target === "cover") setDocumentForm((current) => ({ ...current, coverUrl: url }));
      if (target === "certificate") setCertificateForm((current) => ({ ...current, templateUrl: url }));
    } catch (error) {
      alert(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const saveDocument = async (event: React.FormEvent) => {
    event.preventDefault();
    setUploading(true);
    try {
      const response = await fetch("/api/admin/repository", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "document", ...documentForm }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not publish the document.");
      setDocumentForm({ title: "", description: "", category: "other", fileUrl: "", fileName: "", fileType: "", coverUrl: "", published: true });
      await load();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Could not publish the document.");
    } finally {
      setUploading(false);
    }
  };

  const saveCertificate = async (event: React.FormEvent) => {
    event.preventDefault();
    setUploading(true);
    try {
      const response = await fetch("/api/admin/repository", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "certificate",
          title: certificateForm.title,
          description: certificateForm.description,
          kind: certificateForm.kind,
          templateUrl: certificateForm.templateUrl,
          names: certificateForm.names,
          placement: { x: certificateForm.x, y: certificateForm.y, size: certificateForm.size, color: certificateForm.color, align: certificateForm.align },
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not share the certificate.");
      setCertificateForm({ title: "", description: "", kind: "event", templateUrl: "", names: "", x: 50, y: 62, size: 6, color: "#064e3b", align: "center" });
      await load();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Could not share the certificate.");
    } finally {
      setUploading(false);
    }
  };

  const toggleDocument = async (item: any) => {
    await fetch("/api/admin/repository", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "document", id: item._id, patch: { published: !item.published } }) });
    await load();
  };

  const removeItem = async (type: "document" | "certificate", item: any) => {
    if (!confirm(`Delete ${item.title}?`)) return;
    await fetch("/api/admin/repository", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, id: item._id }) });
    await load();
  };

  if (loading) return <div className="flex min-h-72 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-emerald-600" /></div>;

  return (
    <div className="space-y-8 animate-in fade-in">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-black text-emerald-950"><FileText className="text-emerald-600" /> Document Repository</h2>
        <p className="mt-1 text-sm text-gray-500">Publish official documents and downloadable certificates.</p>
      </div>

      <form onSubmit={saveDocument} className="grid gap-4 rounded-2xl border border-emerald-100 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2"><Plus className="h-5 w-5 text-emerald-600" /><h3 className="font-black text-emerald-950">Add document</h3></div>
        <div className="grid gap-3 md:grid-cols-2">
          <input required value={documentForm.title} onChange={(event) => setDocumentForm({ ...documentForm, title: event.target.value })} placeholder="Document title" className="rounded-xl border border-gray-200 px-3 py-3 text-sm outline-none focus:border-emerald-600" />
          <select value={documentForm.category} onChange={(event) => setDocumentForm({ ...documentForm, category: event.target.value })} className="rounded-xl border border-gray-200 px-3 py-3 text-sm outline-none focus:border-emerald-600">
            <option value="constitution">Constitution</option><option value="proposal">Project proposal</option><option value="report">Report</option><option value="template">Template</option><option value="guide">Guide</option><option value="other">Other</option>
          </select>
        </div>
        <textarea value={documentForm.description} onChange={(event) => setDocumentForm({ ...documentForm, description: event.target.value })} placeholder="Description shown with the document" rows={3} className="rounded-xl border border-gray-200 px-3 py-3 text-sm outline-none focus:border-emerald-600" />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-emerald-300 px-4 py-3 text-sm font-bold text-emerald-800"><UploadCloud className="h-5 w-5" /> {documentForm.fileName || "Upload document (any format)"}<input type="file" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadFile(file, "document"); }} /></label>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-emerald-300 px-4 py-3 text-sm font-bold text-emerald-800"><UploadCloud className="h-5 w-5" /> {documentForm.coverUrl ? "Cover selected" : "Optional cover image"}<input type="file" accept="image/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadFile(file, "cover"); }} /></label>
        </div>
        <button disabled={uploading || !documentForm.fileUrl} className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">Publish document</button>
      </form>

      <form onSubmit={saveCertificate} className="grid gap-4 rounded-2xl border border-emerald-100 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2"><Award className="h-5 w-5 text-emerald-600" /><h3 className="font-black text-emerald-950">Certificate template</h3></div>
        <div className="grid gap-3 md:grid-cols-2">
          <input required value={certificateForm.title} onChange={(event) => setCertificateForm({ ...certificateForm, title: event.target.value })} placeholder="Certificate title" className="rounded-xl border border-gray-200 px-3 py-3 text-sm outline-none focus:border-emerald-600" />
          <select value={certificateForm.kind} onChange={(event) => setCertificateForm({ ...certificateForm, kind: event.target.value })} className="rounded-xl border border-gray-200 px-3 py-3 text-sm outline-none focus:border-emerald-600"><option value="membership">Membership certificate</option><option value="event">Event certificate</option></select>
        </div>
        <textarea value={certificateForm.description} onChange={(event) => setCertificateForm({ ...certificateForm, description: event.target.value })} placeholder="Certificate description" rows={2} className="rounded-xl border border-gray-200 px-3 py-3 text-sm outline-none focus:border-emerald-600" />
        {certificateForm.kind === "event" && <textarea value={certificateForm.names} onChange={(event) => setCertificateForm({ ...certificateForm, names: event.target.value })} placeholder="Paste participant names, one per line or comma-separated" rows={5} className="rounded-xl border border-gray-200 px-3 py-3 text-sm outline-none focus:border-emerald-600" />}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-emerald-300 px-4 py-3 text-sm font-bold text-emerald-800"><UploadCloud className="h-5 w-5" /> {certificateForm.templateUrl ? "Template selected" : "Upload certificate template"}<input type="file" accept="image/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadFile(file, "certificate"); }} /></label>
          {certificateForm.templateUrl && <div className="overflow-hidden rounded-xl border border-emerald-100"><img src={certificateForm.templateUrl} alt="Certificate template preview" className="h-28 w-full object-contain bg-gray-50" /></div>}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {([["x", "Name X %"], ["y", "Name Y %"], ["size", "Name size %"]] as const).map(([key, label]) => (
            <label key={key} className="text-[10px] font-black uppercase text-gray-500">{label}<input type="number" value={certificateForm[key]} onChange={(event) => setCertificateForm({ ...certificateForm, [key]: Number(event.target.value) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900" /></label>
          ))}
          <label className="text-[10px] font-black uppercase text-gray-500">Color<input type="color" value={certificateForm.color} onChange={(event) => setCertificateForm({ ...certificateForm, color: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-gray-200" /></label>
          <label className="text-[10px] font-black uppercase text-gray-500">Align<select value={certificateForm.align} onChange={(event) => setCertificateForm({ ...certificateForm, align: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-200 px-2 py-2 text-sm text-gray-900"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
        </div>
        <button disabled={uploading || !certificateForm.templateUrl} className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">Share certificate</button>
      </form>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h3 className="font-black text-emerald-950">Published documents ({documents.length})</h3>
          {documents.map((item) => (
            <article key={item._id} className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-3"><FileText className="h-5 w-5 shrink-0 text-emerald-600" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-emerald-950">{item.title}</p><p className="text-[10px] text-gray-500">{item.category} · {item.published ? "Visible" : "Hidden"}</p></div><button onClick={() => void toggleDocument(item)} className="rounded-lg border px-2 py-1.5 text-xs font-bold">{item.published ? "Hide" : "Show"}</button><button onClick={() => void removeItem("document", item)} className="p-2 text-rose-600"><Trash2 className="h-4 w-4" /></button></article>
          ))}
        </section>
        <section className="space-y-3">
          <h3 className="font-black text-emerald-950">Certificates ({certificates.length})</h3>
          {certificates.map((item) => (
            <article key={item._id} className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-3"><img src={item.templateUrl} alt="" className="h-12 w-16 rounded-md object-cover" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-emerald-950">{item.title}</p><p className="text-[10px] text-gray-500">{item.kind} · {item.kind === "event" ? `${item.names?.length || 0} names` : "registered members"}</p></div><button onClick={() => void removeItem("certificate", item)} className="p-2 text-rose-600"><Trash2 className="h-4 w-4" /></button></article>
          ))}
        </section>
      </div>
    </div>
  );
}
