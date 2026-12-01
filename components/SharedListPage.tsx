"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import PublicPageShell from "@/components/PublicPageShell";

const PAGE_SIZE = 25;

type ListField = { key: string; label: string; required: boolean };
type ListRow = { id: string; values: Record<string, string>; localNew?: boolean };
type SharedListData = {
  title: string;
  description: string;
  category: "event" | "project";
  maxSlots: number;
  fields: ListField[];
  rows: ListRow[];
};
type PendingCell = { rowId: string; fieldKey: string; value: string };

export default function SharedListPage({ slug }: { slug: string }) {
  const [list, setList] = useState<SharedListData | null>(null);
  const [rows, setRows] = useState<ListRow[]>([]);
  const rowsRef = useRef<ListRow[]>([]);
  const pendingRef = useRef(new Map<string, PendingCell>());
  const timersRef = useRef(new Map<string, number>());
  const createPromisesRef = useRef(new Map<string, Promise<void>>());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [page, setPage] = useState(0);
  const [addingRow, setAddingRow] = useState(false);

  const setRowsSynced = useCallback((update: (current: ListRow[]) => ListRow[]) => {
    const next = update(rowsRef.current);
    rowsRef.current = next;
    setRows(next);
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/api/public/shared-lists/${slug}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load this list.");
        if (!active) return;
        const sharedList = data.list as SharedListData;
        setList(sharedList);
        rowsRef.current = sharedList.rows || [];
        setRows(rowsRef.current);
      })
      .catch((loadError) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load this list.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current.clear();
    };
  }, [slug]);

  useEffect(() => {
    if (!list) return;
    const refreshRows = async () => {
      try {
        const response = await fetch(`/api/public/shared-lists/${slug}`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not refresh shared entries.");
        const remoteRows = data.list.rows as ListRow[];
        setRowsSynced((current) => {
          const currentById = new Map(current.map((row) => [row.id, row]));
          const pendingRowIds = new Set(
            Array.from(pendingRef.current.values(), (cell) => cell.rowId)
          );
          const remoteIds = new Set(remoteRows.map((row) => row.id));
          const mergedRows = remoteRows.map((remote) => {
            const local = currentById.get(remote.id);
            if (!local) return remote;
            const values = { ...remote.values };
            for (const cell of pendingRef.current.values()) {
              if (cell.rowId === remote.id) values[cell.fieldKey] = cell.value;
            }
            return { ...remote, values, localNew: local.localNew };
          });
          current.forEach((local) => {
            if (!remoteIds.has(local.id) && (local.localNew || pendingRowIds.has(local.id))) {
              mergedRows.push(local);
            }
          });
          return mergedRows;
        });
      } catch (refreshError) {
        console.error("Could not refresh shared-list entries:", refreshError);
      }
    };
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshRows();
    }, 5000);
    return () => window.clearInterval(interval);
  }, [list, setRowsSynced, slug]);

  const saveCell = useCallback(async (cellKey: string): Promise<void> => {
    const pending = pendingRef.current.get(cellKey);
    if (!pending) return;
    const row = rowsRef.current.find((entry) => entry.id === pending.rowId);
    if (!row) {
      pendingRef.current.delete(cellKey);
      return;
    }

    setSaveState("saving");
    try {
      if (row.localNew) {
        let creation = createPromisesRef.current.get(row.id);
        if (!creation) {
          const values = { ...row.values };
          creation = (async () => {
            const response = await fetch(`/api/public/shared-lists/${slug}`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ rowId: row.id, values }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Could not save this row.");
            setRowsSynced((current) =>
              current.map((entry) => (entry.id === row.id ? { ...data.row, localNew: false } : entry))
            );
            for (const [key, latest] of pendingRef.current) {
              if (latest.rowId === row.id && values[latest.fieldKey] === latest.value) {
                pendingRef.current.delete(key);
                const timer = timersRef.current.get(key);
                if (timer !== undefined) window.clearTimeout(timer);
                timersRef.current.delete(key);
              }
            }
          })();
          createPromisesRef.current.set(row.id, creation);
        }
        try {
          await creation;
        } finally {
          if (createPromisesRef.current.get(row.id) === creation) createPromisesRef.current.delete(row.id);
        }
        if (pendingRef.current.has(cellKey)) await saveCell(cellKey);
        else if (pendingRef.current.size === 0) setSaveState("saved");
        return;
      }

      const response = await fetch(`/api/public/shared-lists/${slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pending),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save this change.");
      if (pendingRef.current.get(cellKey)?.value === pending.value) pendingRef.current.delete(cellKey);
      if (pendingRef.current.size === 0) setSaveState("saved");
    } catch (saveError) {
      console.error("Shared-list autosave failed:", saveError);
      setError(saveError instanceof Error ? saveError.message : "Could not save this change. Please retry.");
      setSaveState("error");
    }
  }, [setRowsSynced, slug]);

  const scheduleCellSave = useCallback((cell: PendingCell, immediate = false) => {
    const cellKey = `${cell.rowId}:${cell.fieldKey}`;
    pendingRef.current.set(cellKey, cell);
    const oldTimer = timersRef.current.get(cellKey);
    if (oldTimer !== undefined) window.clearTimeout(oldTimer);
    if (immediate) {
      timersRef.current.delete(cellKey);
      void saveCell(cellKey);
      return;
    }
    const timer = window.setTimeout(() => {
      timersRef.current.delete(cellKey);
      void saveCell(cellKey);
    }, 350);
    timersRef.current.set(cellKey, timer);
    setSaveState("saving");
  }, [saveCell]);

  const handleCellChange = (row: ListRow | null, field: ListField, value: string) => {
    let rowId = row?.id;
    if (!rowId) {
      if (list && rowsRef.current.length >= list.maxSlots) {
        setError("All registration slots for this list are full. Existing entries can still be edited.");
        return;
      }
      rowId = crypto.randomUUID();
      setRowsSynced((current) => [...current, { id: rowId!, values: { [field.key]: value }, localNew: true }]);
    } else {
      setRowsSynced((current) =>
        current.map((entry) => (
          entry.id === rowId
            ? { ...entry, values: { ...entry.values, [field.key]: value } }
            : entry
        ))
      );
    }
    scheduleCellSave({ rowId, fieldKey: field.key, value });
  };

  const addRow = async () => {
    if (!list || rowsRef.current.length >= list.maxSlots) {
      setError("All registration slots for this list are full.");
      return;
    }
    setAddingRow(true);
    setError("");
    const rowId = crypto.randomUUID();
    try {
      const response = await fetch(`/api/public/shared-lists/${slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowId, values: {} }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not add a row.");
      setRowsSynced((current) => [...current, data.row]);
      setPage(Math.floor((rowsRef.current.length - 1) / PAGE_SIZE));
      setSaveState("saved");
    } catch (addError) {
      setError(addError instanceof Error ? addError.message : "Could not add a row.");
    } finally {
      setAddingRow(false);
    }
  };

  const deleteRow = async (row: ListRow) => {
    const hasContent = Object.values(row.values || {}).some((value) => value.trim());
    if (hasContent && !window.confirm("Remove this row and all of its information?")) return;
    setError("");
    try {
      const response = await fetch(
        `/api/public/shared-lists/${slug}?rowId=${encodeURIComponent(row.id)}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete this row.");
      setRowsSynced((current) => current.filter((entry) => entry.id !== row.id));
      setSaveState("saved");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete this row.");
    }
  };

  const retryUnsaved = () => {
    for (const cellKey of pendingRef.current.keys()) {
      const timer = timersRef.current.get(cellKey);
      if (timer !== undefined) window.clearTimeout(timer);
      timersRef.current.delete(cellKey);
      void saveCell(cellKey);
    }
  };

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const activePage = Math.min(page, pageCount - 1);
  const pageRows = useMemo(() => {
    const start = activePage * PAGE_SIZE;
    const visible = rows.slice(start, start + PAGE_SIZE);
    return Array.from({ length: PAGE_SIZE }, (_, index) => visible[index] || null);
  }, [activePage, rows]);

  useEffect(() => {
    if (page !== activePage) setPage(activePage);
  }, [activePage, page]);

  return (
    <PublicPageShell>
      <div className="mx-auto max-w-6xl">
        <header className="rounded-3xl bg-gradient-to-br from-emerald-900 to-emerald-950 p-6 text-white shadow-lg sm:p-9">
          <div className="flex items-center gap-3">
            <img src="/icon-192.png" alt="DEKUWEC logo" className="h-14 w-14 rounded-full border-2 border-white/30 bg-white object-cover" />
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-200">Dedan Kimathi University of Technology</p>
              <h1 className="mt-1 text-lg font-black sm:text-xl">Wildlife &amp; Environmental Club</h1>
            </div>
          </div>
          <p className="mt-5 border-l-2 border-lime-300 pl-3 text-sm italic text-emerald-100">
            “Learn to conserve for a better tomorrow.”
          </p>
        </header>

        {loading ? (
          <div className="flex min-h-64 items-center justify-center gap-2 text-sm font-semibold text-emerald-800">
            <Loader2 className="h-5 w-5 animate-spin" /> Loading shared list…
          </div>
        ) : error && !list ? (
          <div role="alert" className="mt-6 rounded-2xl border border-rose-200 bg-white p-6 text-center font-semibold text-rose-700">{error}</div>
        ) : list ? (
          <section className="mt-6 overflow-hidden rounded-3xl border border-emerald-100 bg-white shadow-sm">
            <div className="border-b border-emerald-100 p-5 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-emerald-800">
                    {list.category} sign-up
                  </span>
                  <h2 className="mt-3 text-2xl font-black text-emerald-950 sm:text-3xl">{list.title}</h2>
                </div>
                <div role="status" className="inline-flex items-center gap-1.5 rounded-full bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-600">
                  {saveState === "saving" ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…</> : null}
                  {saveState === "saved" ? <><Check className="h-3.5 w-3.5 text-emerald-600" /> All changes saved</> : null}
                  {saveState === "error" ? <button type="button" onClick={retryUnsaved} className="inline-flex items-center gap-1 text-rose-700"><RefreshCw className="h-3.5 w-3.5" /> Save failed · Retry</button> : null}
                  {saveState === "idle" ? "Edits save automatically" : null}
                </div>
              </div>
              {list.description ? <p className="mt-3 max-w-3xl whitespace-pre-wrap text-sm leading-relaxed text-gray-600">{list.description}</p> : null}
              <p className="mt-3 text-xs text-gray-500">
                Anyone with this link can add or edit entries. Changes are shared live.
              </p>
              {rows.length >= list.maxSlots ? (
                <p role="status" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
                  Registration is closed because all {list.maxSlots} slots are taken. Existing entries can still be edited.
                </p>
              ) : null}
            </div>

            {error && list ? <p role="alert" className="mx-5 mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 sm:mx-7">{error}</p> : null}

            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 sm:px-7">
              <p className="text-xs font-semibold text-gray-500">
                {rows.length} of {list.maxSlots} slots taken · {list.fields.length} fields
              </p>
              <button
                type="button"
                onClick={() => void addRow()}
                disabled={addingRow || rows.length >= list.maxSlots}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {addingRow ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {rows.length >= list.maxSlots ? "No slots available" : "Add row"}
              </button>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left">
                <thead>
                  <tr className="bg-emerald-900 text-xs font-bold uppercase tracking-wide text-white">
                    <th className="sticky left-0 z-10 w-14 bg-emerald-900 px-3 py-3 text-center">#</th>
                    {list.fields.map((field) => (
                      <th key={field.key} className="min-w-48 px-3 py-3">
                        {field.label}{field.required ? <span className="ml-1 text-lime-300">*</span> : null}
                      </th>
                    ))}
                    <th className="w-16 px-3 py-3 text-center">Remove</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row, index) => {
                    const rowNumber = activePage * PAGE_SIZE + index + 1;
                    return (
                      <tr key={row?.id || `blank-${rowNumber}`} className="border-b border-gray-100 even:bg-emerald-50/30 hover:bg-lime-50/50">
                        <td className="sticky left-0 bg-inherit px-3 py-1 text-center text-xs font-semibold text-gray-500">{rowNumber}</td>
                        {list.fields.map((field) => (
                          <td key={field.key} className="p-1">
                            <input
                              aria-label={`${field.label}, row ${rowNumber}`}
                              value={row?.values?.[field.key] || ""}
                              maxLength={1000}
                              onChange={(event) => handleCellChange(row, field, event.target.value)}
                              onBlur={(event) => {
                                if (row) scheduleCellSave({
                                  rowId: row.id,
                                  fieldKey: field.key,
                                  value: event.currentTarget.value,
                                }, true);
                              }}
                              placeholder={row ? "" : `Enter ${field.label.toLowerCase()}`}
                              className="w-full rounded-md border border-transparent bg-transparent px-2.5 py-2.5 text-sm text-gray-800 outline-none transition placeholder:text-gray-300 focus:border-emerald-300 focus:bg-white focus:ring-2 focus:ring-emerald-100"
                            />
                          </td>
                        ))}
                        <td className="px-2 py-1 text-center">
                          {row ? (
                            <button
                              type="button"
                              aria-label={`Delete row ${rowNumber}`}
                              onClick={() => void deleteRow(row)}
                              disabled={row.localNew}
                              title={row.localNew ? "Wait until this row has saved before removing it." : `Delete row ${rowNumber}`}
                              className="rounded-lg p-2 text-gray-400 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-gray-100 p-4 sm:px-7">
              <p className="text-xs text-gray-500">Showing rows {activePage * PAGE_SIZE + 1}–{Math.min((activePage + 1) * PAGE_SIZE, Math.max(rows.length, (activePage + 1) * PAGE_SIZE))}</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activePage === 0}
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" /> Previous
                </button>
                <span className="text-xs font-semibold text-gray-600">{activePage + 1} / {pageCount}</span>
                <button
                  type="button"
                  disabled={activePage >= pageCount - 1}
                  onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>
        ) : null}
      </div>
    </PublicPageShell>
  );
}
