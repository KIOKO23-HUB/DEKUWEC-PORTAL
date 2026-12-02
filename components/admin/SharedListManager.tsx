"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Download, ExternalLink, Loader2, Plus, Trash2 } from "lucide-react";
import { buildSharedListWordHtml } from "@/lib/shared-list-word";

type ListField = { key: string; label: string; required: boolean };
type SharedList = {
  slug: string;
  title: string;
  category: "event" | "project";
  fields: ListField[];
  rowCount: number;
  maxSlots: number;
  createdAt: string;
};

type ExportListResponse = {
  list?: {
    title: string;
    description: string;
    fields: ListField[];
    rows: { values: Record<string, string> }[];
  };
  error?: string;
};

const FIELD_LIMIT = 40;
const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-500";

async function readJsonResponse<T>(response: Response): Promise<T> {
  const body = await response.text();
  try {
    return JSON.parse(body) as T;
  } catch {
    const message = response.redirected
      ? "The request was redirected to a web page. Refresh Admin and sign in again."
      : "The server returned a web page instead of list data. Refresh the page and try again.";
    throw new Error(message);
  }
}

export default function SharedListManager({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [lists, setLists] = useState<SharedList[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<"event" | "project">("event");
  const [maxSlots, setMaxSlots] = useState(30);
  const [fields, setFields] = useState([{ label: "Full name", required: true }]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busySlug, setBusySlug] = useState("");
  const [downloadingSlug, setDownloadingSlug] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [copiedSlug, setCopiedSlug] = useState("");

  const loadLists = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/shared-lists", {
        cache: "no-store",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      const data = await readJsonResponse<{ error?: string; lists?: SharedList[] }>(response);
      if (response.status === 401) onUnauthorized();
      if (!response.ok) throw new Error(data.error || "Could not load shared lists.");
      setLists(Array.isArray(data.lists) ? data.lists : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load shared lists.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLists();
  }, []);

  const createList = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/shared-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ title, description, category, maxSlots, fields }),
      });
      const data = await readJsonResponse<{ error?: string; list?: SharedList }>(response);
      if (response.status === 401) onUnauthorized();
      if (!response.ok || !data.list) throw new Error(data.error || "Could not create this list.");
      const createdList = data.list;
      setLists((current) => [createdList, ...current]);
      setTitle("");
      setDescription("");
      setCategory("event");
      setMaxSlots(30);
      setFields([{ label: "Full name", required: true }]);
      setNotice("List created. Copy its public link below to share it.");
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not create this list.");
    } finally {
      setSaving(false);
    }
  };

  const copyLink = async (slug: string) => {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
    const url = new URL(`/list/${slug}`, baseUrl).toString();
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      setNotice("Public list link copied.");
      window.setTimeout(() => setCopiedSlug(""), 2000);
    } catch (copyError) {
      setError(copyError instanceof Error ? "Clipboard access failed. Open the public link and copy it from the address bar." : "Could not copy the link.");
    }
  };

  const deleteList = async (list: SharedList) => {
    if (!window.confirm(`Delete "${list.title}" and all of its entries? This cannot be undone.`)) return;
    setBusySlug(list.slug);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/shared-lists/${list.slug}`, {
        method: "DELETE",
        cache: "no-store",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      const data = await readJsonResponse<{ error?: string }>(response);
      if (response.status === 401) onUnauthorized();
      if (!response.ok) throw new Error(data.error || "Could not delete this list.");
      setLists((current) => current.filter((entry) => entry.slug !== list.slug));
      setNotice("Shared list deleted.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete this list.");
    } finally {
      setBusySlug("");
    }
  };

  const downloadList = async (list: SharedList) => {
    setDownloadingSlug(list.slug);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/public/shared-lists/${list.slug}`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      const data = await readJsonResponse<ExportListResponse>(response);
      if (!response.ok || !data.list) {
        throw new Error(data.error || "Could not load the latest list entries.");
      }

      const exportList = data.list;
      const documentHtml = buildSharedListWordHtml(
        exportList.title,
        exportList.description,
        exportList.fields,
        exportList.rows
      );
      const blobUrl = URL.createObjectURL(
        new Blob(["\uFEFF", documentHtml], { type: "application/msword;charset=utf-8" })
      );
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = `${list.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "shared-list"}-${list.slug.slice(0, 8)}.doc`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      setNotice(`Downloaded the latest entries for "${list.title}" as a Word document.`);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Could not download this list.");
    } finally {
      setDownloadingSlug("");
    }
  };

  return (
    <section className="space-y-5 rounded-3xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-7">
      <div>
        <h3 className="text-xl font-black text-emerald-950">Shared sign-up lists</h3>
        <p className="mt-1 text-sm text-gray-600">
          Create a public, spreadsheet-style list for an event or project. Anyone with its link can add,
          edit, or remove entries; changes save automatically.
        </p>
      </div>

      <form onSubmit={createList} className="space-y-4 rounded-2xl bg-emerald-50/60 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <label className="block text-xs font-bold text-emerald-950">
            List title
            <input
              required
              maxLength={120}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Karuru Falls Trip Sign-up"
              className={`${inputClass} mt-1 font-normal`}
            />
          </label>
          <label className="block text-xs font-bold text-emerald-950">
            List type
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as "event" | "project")}
              className={`${inputClass} mt-1 font-normal`}
            >
              <option value="event">Event</option>
              <option value="project">Project</option>
            </select>
          </label>
        </div>

        <label className="block text-xs font-bold text-emerald-950 sm:max-w-xs">
          Registration slots
          <input
            type="number"
            min={1}
            max={250}
            step={1}
            required
            value={maxSlots}
            onChange={(event) => setMaxSlots(Number(event.target.value))}
            className={`${inputClass} mt-1 font-normal`}
          />
          <span className="mt-1 block font-normal text-gray-500">The list closes automatically when all slots are taken (maximum 250).</span>
        </label>

        <label className="block text-xs font-bold text-emerald-950">
          Instructions or details (optional)
          <textarea
            rows={2}
            maxLength={2000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Tell members what this list is for and what they should enter."
            className={`${inputClass} mt-1 font-normal`}
          />
        </label>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-black uppercase tracking-wide text-emerald-900">Information fields</h4>
            <button
              type="button"
              disabled={fields.length >= FIELD_LIMIT}
              onClick={() => setFields((current) => [...current, { label: "", required: false }])}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" /> Add field
            </button>
          </div>
          {fields.map((field, index) => (
            <div key={index} className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-100 bg-white p-2">
              <input
                required
                maxLength={80}
                value={field.label}
                onChange={(event) =>
                  setFields((current) =>
                    current.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, label: event.target.value } : item
                    )
                  )
                }
                placeholder={`Field ${index + 1}, e.g. Registration number`}
                className="min-w-[180px] flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
              <label className="flex items-center gap-1.5 whitespace-nowrap px-2 text-xs font-semibold text-gray-600">
                <input
                  type="checkbox"
                  checked={field.required}
                  onChange={(event) =>
                    setFields((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, required: event.target.checked } : item
                      )
                    )
                  }
                  className="accent-emerald-700"
                />
                Required
              </label>
              <button
                type="button"
                aria-label={`Remove ${field.label || `field ${index + 1}`}`}
                disabled={fields.length === 1}
                onClick={() => setFields((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <p className="text-[11px] text-gray-500">Add up to {FIELD_LIMIT} fields. Field labels must be unique.</p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60 sm:w-auto"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Create shared list
        </button>
      </form>

      {notice ? <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{notice}</p> : null}
      {error ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p> : null}

      <div>
        <h4 className="mb-3 text-sm font-black text-gray-800">Created lists</h4>
        {loading ? (
          <div className="flex items-center gap-2 py-5 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading lists…</div>
        ) : lists.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">No shared lists yet.</p>
        ) : (
          <div className="space-y-2">
            {lists.map((list) => {
              const baseUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
              const url = new URL(`/list/${list.slug}`, baseUrl).toString();
              return (
                <div key={list.slug} className="flex flex-col gap-3 rounded-xl border border-gray-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-gray-900">{list.title}</p>
                    <p className="text-xs text-gray-500">
                      {list.category === "event" ? "Event" : "Project"} · {list.rowCount}/{list.maxSlots} slots · {list.fields.length} fields
                    </p>
                    <a href={url} target="_blank" rel="noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-xs font-semibold text-emerald-700 hover:underline">
                      {url} <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => void downloadList(list)}
                      disabled={downloadingSlug === list.slug}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                    >
                      {downloadingSlug === list.slug ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                      Download Word
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyLink(list.slug)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      {copiedSlug === list.slug ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedSlug === list.slug ? "Copied" : "Copy link"}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${list.title}`}
                      disabled={busySlug === list.slug}
                      onClick={() => void deleteList(list)}
                      className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                    >
                      {busySlug === list.slug ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
