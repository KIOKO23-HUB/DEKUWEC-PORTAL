"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export type SavedSnapEntry = {
  snapId: string;
  source: "official" | "community";
  savedAt: string;
  snap: {
    _id: string;
    imageUrl?: string;
    videoUrl?: string;
    mediaType?: "image" | "video";
    title?: string;
    caption?: string;
    description?: string;
    photographer?: string;
    fullName?: string;
    userProfilePic?: string;
    type?: "winner" | "honourable" | "top_submission";
    kind?: "reel" | "story";
    expiresAt?: string;
    eventTitle?: string;
    createdAt?: string;
  };
};

export function useSavedSnaps(signedIn: boolean) {
  const [entries, setEntries] = useState<SavedSnapEntry[]>([]);
  const [loading, setLoading] = useState(signedIn);
  const [error, setError] = useState("");

  const loadSavedSnaps = useCallback(async () => {
    if (!signedIn) {
      setEntries([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/account/saved-snaps", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load saved snaps.");
      setEntries(Array.isArray(data.savedSnaps) ? data.savedSnaps : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load saved snaps.");
    } finally {
      setLoading(false);
    }
  }, [signedIn]);

  useEffect(() => {
    void loadSavedSnaps();
  }, [loadSavedSnaps]);

  const savedItemIds = useMemo(
    () => entries.map((entry) => `${entry.source}:${entry.snapId}`),
    [entries]
  );

  const toggleSaved = useCallback(
    async (item: { id: string; source?: "official" | "community" }) => {
      if (!signedIn) throw new Error("Sign in to save snaps to your account.");
      if (!item.source) throw new Error("This snap cannot be saved.");

      const key = `${item.source}:${item.id}`;
      const isSaved = savedItemIds.includes(key);
      setError("");
      const response = await fetch("/api/account/saved-snaps", {
        method: isSaved ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapId: item.id, source: item.source }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update saved snaps.");

      if (isSaved) {
        setEntries((current) =>
          current.filter((entry) => `${entry.source}:${entry.snapId}` !== key)
        );
      } else {
        await loadSavedSnaps();
      }
      return !isSaved;
    },
    [loadSavedSnaps, savedItemIds, signedIn]
  );

  return { entries, savedItemIds, loading, error, loadSavedSnaps, toggleSaved };
}
