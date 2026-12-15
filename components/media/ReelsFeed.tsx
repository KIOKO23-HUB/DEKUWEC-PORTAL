"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BadgeCheck,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  Ellipsis,
  Heart,
  Loader2,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Repeat2,
  Send,
  Share2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { optimizedImage, responsiveImageSet } from "@/lib/image";
import { optimizedVideo, videoPoster } from "@/lib/video";

export type ReelComment = {
  id?: string;
  clerkId?: string;
  name: string;
  text: string;
  createdAt?: string;
};

export type ReelItem = {
  id: string;
  src: string;
  kind?: "image" | "video";
  poster?: string;
  authorName: string;
  authorAvatar?: string;
  authorId?: string;
  subtitle?: string;
  caption?: string;
  createdAt?: string;
  badge?: string;
  likes?: string[];
  likesCount?: number;
  currentUserLiked?: boolean;
  comments?: ReelComment[];
  commentsCount?: number;
  reposts?: string[];
  repostsCount?: number;
  currentUserReposted?: boolean;
  href?: string;
  source?: "official" | "community";
  isStory?: boolean;
  expiresAt?: string;
  eventTitle?: string;
  musicTrackId?: string;
  musicTitle?: string;
  musicArtist?: string;
  musicAudioUrl?: string;
  musicTrackUrl?: string;
  musicLicenseUrl?: string;
};

type ReelsFeedProps = {
  items: ReelItem[];
  currentUserId?: string;
  onLike?: (item: ReelItem, liked: boolean) => void;
  onComment?: (item: ReelItem, text: string) => Promise<void> | void;
  onRepost?: (item: ReelItem) => void;
  onShare?: (item: ReelItem) => void;
  storiesTitle?: string;
  onAddStory?: () => void;
  layout?: "feed" | "grid";
  emptyState?: React.ReactNode;
  initialOpenId?: string;
  compactMobileMedia?: boolean;
  enableItemMenu?: boolean;
  savedItemIds?: string[];
  onSave?: (item: ReelItem) => Promise<boolean | void> | boolean | void;
  onActionMessage?: (message: string) => void;
};

const timeAgo = (value?: string) => {
  if (!value) return "";
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.max(1, Math.round((Date.now() - then) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(value).toLocaleDateString();
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "D";

function Avatar({ src, name, size = 36 }: { src?: string; name: string; size?: number }) {
  return src ? (
    <img
      src={src}
      alt={name}
      width={size}
      height={size}
      className="rounded-full object-cover ring-2 ring-white"
      style={{ width: size, height: size }}
      loading="lazy"
    />
  ) : (
    <span
      className="flex items-center justify-center rounded-full bg-emerald-100 font-black text-emerald-800 ring-2 ring-white"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  );
}

/**
 * Feed/story thumbnail. Videos are represented by a Cloudinary first-frame
 * image so a page of reels does not preload every clip.
 */
function Thumb({
  item,
  width,
  alt,
  className,
  priority = false,
}: {
  item: ReelItem;
  width: number;
  alt: string;
  className: string;
  priority?: boolean;
}) {
  if (item.kind !== "video") {
    const responsiveWidths = width <= 200 ? [96, 160, 240] : width <= 600 ? [240, 360, 600] : [360, 640, 960];
    return (
      <img
        src={optimizedImage(item.src, width)}
        srcSet={responsiveImageSet(item.src, responsiveWidths)}
        sizes={width <= 200 ? "80px" : `(max-width: 640px) 50vw, ${width}px`}
        alt={alt}
        className={className}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
      />
    );
  }

  const poster = item.poster || videoPoster(item.src, width);
  if (poster) {
    return (
      <img
        src={poster}
        alt={alt}
        className={className}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
      />
    );
  }

  return (
    <span className={`${className} flex items-center justify-center bg-emerald-950`}>
      <Play className="h-6 w-6 text-white/80" />
    </span>
  );
}

function Media({
  item,
  muted,
  volume,
  paused,
  onEnded,
  onProgress,
  onToggleMute,
  onTogglePause,
  onAutoplayBlocked,
  compactMobileMedia,
}: {
  item: ReelItem;
  muted: boolean;
  volume: number;
  paused: boolean;
  onEnded?: () => void;
  onProgress?: (percent: number) => void;
  onToggleMute?: () => void;
  onTogglePause?: () => void;
  onAutoplayBlocked?: () => void;
  compactMobileMedia: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (video) video.muted = muted;
    const music = musicRef.current;
    if (music) music.muted = muted;
  }, [muted]);

  useEffect(() => {
    const video = videoRef.current;
    if (video) video.volume = volume;
    const music = musicRef.current;
    if (music) music.volume = volume;
  }, [volume]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    const music = musicRef.current;
    if (music) {
      music.pause();
      music.currentTime = 0;
    }
  }, [item.id]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const music = musicRef.current;
    if (paused) {
      video.pause();
      music?.pause();
      return;
    }
    video.play().catch(() => {
      // Browsers block sound until the member interacts. Fall back to muted
      // playback and let them tap the sound button.
      onAutoplayBlocked?.();
    });
    music?.play().catch(() => onAutoplayBlocked?.());
  }, [paused, muted, item.id, item.musicAudioUrl, onAutoplayBlocked]);

  if (item.kind === "video") {
    return (
      <div className="relative flex h-full w-full items-center justify-center bg-black">
        {item.musicAudioUrl ? (
          <audio ref={musicRef} src={item.musicAudioUrl} preload="none" />
        ) : null}
        <video
          ref={videoRef}
          src={optimizedVideo(item.src)}
          poster={item.poster || videoPoster(item.src, 640)}
          className={`reel-media object-contain ${
            compactMobileMedia ? "max-h-[68dvh] max-w-[74vw] sm:max-h-full sm:max-w-full" : ""
          }`}
          muted={muted}
          playsInline
          preload="metadata"
          onEnded={() => {
            musicRef.current?.pause();
            onEnded?.();
          }}
          onTimeUpdate={(event) => {
            const el = event.currentTarget;
            if (el.duration) onProgress?.((el.currentTime / el.duration) * 100);
          }}
          onClick={onTogglePause}
        />
        {paused ? (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="rounded-full bg-black/45 p-4 text-white backdrop-blur">
              <Play className="h-7 w-7 fill-current" />
            </span>
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-center bg-black">
      <img
        src={optimizedImage(item.src, 720)}
        srcSet={responsiveImageSet(item.src, [480, 720, 1080])}
        sizes="(max-width: 640px) 76vw, 440px"
        alt={item.caption || `${item.authorName} nature snap`}
        className={`object-contain ${
          compactMobileMedia
            ? "max-h-[70dvh] max-w-[76vw] sm:max-h-full sm:max-w-full"
            : "max-h-[78dvh] max-w-[88vw] sm:max-h-full sm:max-w-full"
        }`}
        loading="eager"
        fetchPriority="high"
        decoding="async"
        onClick={onTogglePause}
      />
    </div>
  );
}

function ActionButton({
  label,
  count,
  active,
  onClick,
  children,
}: {
  label: string;
  count?: number;
  active?: boolean;
  onClick: (event: React.MouseEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`group flex flex-col items-center gap-1 text-white transition ${
        active ? "text-rose-300" : "hover:text-lime-200"
      }`}
    >
      <span
        className={`flex h-11 w-11 items-center justify-center rounded-full border border-white/15 backdrop-blur transition active:scale-90 ${
          active ? "bg-rose-500/90" : "bg-white/10 group-hover:bg-white/20"
        }`}
      >
        {children}
      </span>
      {typeof count === "number" ? (
        <span className="text-[11px] font-bold tabular-nums drop-shadow">{count}</span>
      ) : (
        <span className="text-[10px] font-semibold drop-shadow">{label}</span>
      )}
    </button>
  );
}

export default function ReelsFeed({
  items,
  currentUserId,
  onLike,
  onComment,
  onRepost,
  onShare,
  storiesTitle = "Stories",
  onAddStory,
  layout = "feed",
  emptyState,
  initialOpenId,
  compactMobileMedia = false,
  enableItemMenu = false,
  savedItemIds = [],
  onSave,
  onActionMessage,
}: ReelsFeedProps) {
  const [local, setLocal] = useState<ReelItem[]>(items);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  // Reels start with sound. If the browser blocks autoplay with audio, the
  // player falls back to muted and shows a "Tap for sound" control.
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [burst, setBurst] = useState("");
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const imageTimer = useRef<number | null>(null);
  const openedInitial = useRef(false);

  const storyGroups = useMemo(() => {
    const groups = new Map<string, ReelItem[]>();
    local.forEach((item) => {
      if (!item.isStory) return;
      const authorId = item.authorId?.trim();
      const normalizedAuthorName = item.authorName.trim().replace(/\s+/g, " ").toLowerCase();
      const key = authorId
        ? `user:${authorId}`
        : normalizedAuthorName
          ? `name:${normalizedAuthorName}`
          : `story:${item.id}`;
      const group = groups.get(key) || [];
      group.push(item);
      groups.set(key, group);
    });

    return Array.from(groups, ([key, group]) => ({
      key,
      stories: group.slice().sort((a, b) => {
        const first = Date.parse(a.createdAt || "");
        const second = Date.parse(b.createdAt || "");
        return (Number.isNaN(first) ? 0 : first) - (Number.isNaN(second) ? 0 : second);
      }),
    })).sort((a, b) => {
      const latestA = Date.parse(a.stories[a.stories.length - 1]?.createdAt || "");
      const latestB = Date.parse(b.stories[b.stories.length - 1]?.createdAt || "");
      return (Number.isNaN(latestB) ? 0 : latestB) - (Number.isNaN(latestA) ? 0 : latestA);
    });
  }, [local]);

  useEffect(() => {
    setLocal(items);
  }, [items]);

  useEffect(() => {
    if (!initialOpenId || openedInitial.current) return;
    const index = items.findIndex((item) => item.id === initialOpenId);
    if (index >= 0) {
      openedInitial.current = true;
      setOpenIndex(index);
    }
  }, [initialOpenId, items]);

  const current = openIndex !== null ? local[openIndex] : null;
  const activeStoryGroup = current?.isStory
    ? storyGroups.find((group) => group.stories.some((item) => item.id === current.id))
    : undefined;
  const sequenceItems = activeStoryGroup?.stories || local;

  const close = useCallback(() => {
    setOpenIndex(null);
    setSheetFor(null);
    setMenuFor(null);
    setDraft("");
  }, []);

  const openAt = useCallback((index: number) => {
    setPaused(false);
    setProgress(0);
    setSheetFor(null);
    setMenuFor(null);
    setOpenIndex(index);
  }, []);

  const step = useCallback(
    (direction: 1 | -1) => {
      setProgress(0);
      setPaused(false);
      setMenuFor(null);
      setOpenIndex((index) => {
        if (index === null) return index;
        if (local[index]?.isStory && activeStoryGroup?.stories.length) {
          const storyIndex = activeStoryGroup.stories.findIndex((item) => item.id === local[index].id);
          if (storyIndex >= 0) {
            const nextStoryIndex =
              (storyIndex + direction + activeStoryGroup.stories.length) % activeStoryGroup.stories.length;
            return local.findIndex((item) => item.id === activeStoryGroup.stories[nextStoryIndex].id);
          }
        }
        const next = index + direction;
        if (next < 0) return local.length - 1;
        if (next >= local.length) return 0;
        return next;
      });
    },
    [activeStoryGroup, local]
  );

  useEffect(() => {
    if (openIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openIndex, close, step]);

  useEffect(() => {
    // Pause auto-advance while paused, or while reading/writing a comment.
    if (openIndex === null || !current || sheetFor || menuFor || paused) return;
    if (current.kind === "video") return;
    if (imageTimer.current) window.clearTimeout(imageTimer.current);

    setProgress(0);
    const started = Date.now();
    const tick = window.setInterval(() => {
      setProgress(Math.min(100, ((Date.now() - started) / 6500) * 100));
    }, 100);
    imageTimer.current = window.setTimeout(() => step(1), 6500);

    return () => {
      window.clearInterval(tick);
      if (imageTimer.current) window.clearTimeout(imageTimer.current);
    };
  }, [openIndex, current, step, sheetFor, menuFor, paused]);

  const patch = (id: string, updater: (item: ReelItem) => ReelItem) =>
    setLocal((list) => list.map((item) => (item.id === id ? updater(item) : item)));

  const toggleLike = (item: ReelItem) => {
    const likes = item.likes || [];
    const liked = !!currentUserId && (item.currentUserLiked ?? likes.includes(currentUserId));
    const nextLikes = liked
      ? likes.filter((id) => id !== currentUserId)
      : currentUserId
        ? [...likes, currentUserId]
        : likes;
    patch(item.id, (entry) => ({ ...entry, likes: nextLikes, likesCount: Math.max(0, (entry.likesCount ?? likes.length) + (liked ? -1 : 1)), currentUserLiked: !liked }));
    if (!liked) {
      setBurst(item.id);
      window.setTimeout(() => setBurst(""), 900);
    }
    onLike?.(item, !liked);
  };

  const toggleRepost = (item: ReelItem) => {
    const reposts = item.reposts || [];
    const done = !!currentUserId && (item.currentUserReposted ?? reposts.includes(currentUserId));
    patch(item.id, (entry) => ({
      ...entry,
      reposts: done
        ? reposts.filter((id) => id !== currentUserId)
        : currentUserId
          ? [...reposts, currentUserId]
          : reposts,
          repostsCount: Math.max(0, (entry.repostsCount ?? reposts.length) + (done ? -1 : 1)),
          currentUserReposted: !done,
    }));
    onRepost?.(item);
  };

  const share = async (item: ReelItem) => {
    const url = `${window.location.origin}${item.href || "/nature-snaps"}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: item.caption || "DEKUWEC",
          text: item.caption || item.authorName,
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
      }
    } catch {
      /* dismissed */
    }
    onShare?.(item);
  };

  const download = async (item: ReelItem) => {
    try {
      const name = (item.caption || item.authorName || "dekuwec-snap")
        .normalize("NFKD")
        .replace(/[^a-z0-9_-]+/gi, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60) || "dekuwec-snap";
      const url = `/api/public/snaps/download?url=${encodeURIComponent(item.src)}&name=${encodeURIComponent(name)}`;
      const response = await fetch(url);
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Could not download this snap.");
      }
      const blobUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = `${name}.${response.headers.get("content-type")?.split("/")[1]?.split(";")[0] || "media"}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      onActionMessage?.("Snap download started.");
    } catch (error) {
      onActionMessage?.(error instanceof Error ? error.message : "Could not download this snap.");
    } finally {
      setMenuFor(null);
    }
  };

  const save = async (item: ReelItem) => {
    try {
      const saved = await onSave?.(item);
      onActionMessage?.(
        typeof saved === "boolean" ? (saved ? "Snap saved to your account." : "Removed from your saved items.")
          : savedItemIds.includes(`${item.source}:${item.id}`)
          ? "Removed from your saved items."
          : "Snap saved to your account."
      );
    } catch (error) {
      onActionMessage?.(error instanceof Error ? error.message : "Could not save this snap.");
    } finally {
      setMenuFor(null);
    }
  };

  const itemMenu = (item: ReelItem, placement = "right-2 top-2") => {
    if (!enableItemMenu) return null;
    const saved = savedItemIds.includes(`${item.source}:${item.id}`);
    return (
      <div className={`absolute ${placement} z-30`} onClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          aria-label="Snap options"
          aria-expanded={menuFor === item.id}
          onClick={() => setMenuFor((currentMenu) => (currentMenu === item.id ? null : item.id))}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-black/65 text-white shadow backdrop-blur transition hover:bg-black/85"
        >
          <Ellipsis className="h-5 w-5" />
        </button>
        {menuFor === item.id ? (
          <div className="absolute right-0 mt-1 min-w-48 overflow-hidden rounded-xl border border-white/10 bg-white p-1 text-slate-800 shadow-xl">
            {onSave ? (
              <button
                type="button"
                onClick={() => void save(item)}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-bold hover:bg-emerald-50"
              >
                {saved ? <BookmarkCheck className="h-4 w-4 text-emerald-700" /> : <Bookmark className="h-4 w-4" />}
                {saved ? "Remove from saved items" : "Save to your account"}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void download(item)}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-bold hover:bg-emerald-50"
            >
              <Download className="h-4 w-4" /> Download snap
            </button>
          </div>
        ) : null}
      </div>
    );
  };

  const submitComment = async (item: ReelItem) => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    const optimistic: ReelComment = {
      id: `local-${Date.now()}`,
      clerkId: currentUserId,
      name: "You",
      text,
      createdAt: new Date().toISOString(),
    };
    patch(item.id, (entry) => ({
      ...entry,
      comments: [...(entry.comments || []), optimistic],
      commentsCount: (entry.commentsCount ?? entry.comments?.length ?? 0) + 1,
    }));
    setDraft("");
    try {
      await onComment?.(item, text);
    } finally {
      setSending(false);
    }
  };

  const cardActions = (item: ReelItem) => {
    const likes = item.likes || [];
    const liked = !!currentUserId && (item.currentUserLiked ?? likes.includes(currentUserId));
    const comments = item.comments || [];
    const reposted = !!currentUserId && (item.currentUserReposted ?? (item.reposts || []).includes(currentUserId));
    return (
      <div className="flex items-center gap-4 border-t border-emerald-50 px-4 py-3">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            toggleLike(item);
          }}
          className={`inline-flex items-center gap-1.5 text-sm font-bold transition ${
            liked ? "text-rose-600" : "text-slate-600 hover:text-rose-600"
          }`}
          aria-label={liked ? "Unlike" : "Like"}
        >
          <Heart className={`h-5 w-5 ${liked ? "fill-current" : ""}`} />
          <span className="tabular-nums">{item.likesCount ?? likes.length}</span>
        </button>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            openAt(local.findIndex((entry) => entry.id === item.id));
            setSheetFor(item.id);
          }}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 transition hover:text-emerald-700"
          aria-label="Comments"
        >
          <MessageCircle className="h-5 w-5" />
          <span className="tabular-nums">{item.commentsCount ?? comments.length}</span>
        </button>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            toggleRepost(item);
          }}
          className={`inline-flex items-center gap-1.5 text-sm font-bold transition ${
            reposted ? "text-emerald-700" : "text-slate-600 hover:text-emerald-700"
          }`}
          aria-label="Repost"
        >
          <Repeat2 className="h-5 w-5" />
          <span className="tabular-nums">{item.repostsCount ?? (item.reposts || []).length}</span>
        </button>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            share(item);
          }}
          className="ml-auto inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 transition hover:text-emerald-700"
          aria-label="Share"
        >
          <Share2 className="h-5 w-5" />
        </button>
      </div>
    );
  };

  // Warm the next story/clip thumbnail while the current item is being viewed.
  const sequenceIndex = current ? sequenceItems.findIndex((item) => item.id === current.id) : -1;

  useEffect(() => {
    if (!current || sequenceItems.length < 2) return;
    const next = sequenceItems[(sequenceIndex + 1) % sequenceItems.length];
    if (!next) return;
    const source =
      next.kind === "video"
        ? videoPoster(next.src, 480)
        : optimizedImage(next.src, 640);
    if (!source) return;
    const image = new window.Image();
    image.decoding = "async";
    image.src = source;
  }, [current?.id, sequenceItems, sequenceIndex]);

  if (local.length === 0) {
    return <>{emptyState}</>;
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-black uppercase tracking-[0.16em] text-emerald-900">
            {storiesTitle}
            {storyGroups.length > 0 ? ` · ${storyGroups.length} members` : ""}
          </h2>
          {onAddStory ? (
            <button
              type="button"
              onClick={onAddStory}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add yours
            </button>
          ) : null}
        </div>

        <div className="scrollbar-hide -mx-1 flex touch-pan-x gap-3 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden">
          {storyGroups.map((group, index) => {
            const firstStory = group.stories[0];
            const latestStory = group.stories[group.stories.length - 1];
            const avatar = latestStory.authorAvatar || firstStory.authorAvatar;
            return (
              <button
                key={`story-${group.key}`}
                type="button"
                onClick={() => openAt(local.findIndex((entry) => entry.id === firstStory.id))}
                className="campus-story-button group flex w-[68px] shrink-0 flex-col items-center gap-1.5 active:scale-95"
              >
                <span className="campus-story-ring story-ring rounded-full p-[2px] transition-transform">
                  <span className="block rounded-full bg-white p-[2px]">
                    <span className="relative block h-14 w-14 overflow-hidden rounded-full bg-emerald-100">
                      {latestStory.src ? (
                        <Thumb
                          item={latestStory}
                          width={160}
                          alt={latestStory.authorName}
                          className="h-full w-full object-cover"
                          priority={index < 4}
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center">
                          <Avatar src={avatar} name={latestStory.authorName} size={56} />
                        </span>
                      )}
                      {latestStory.kind === "video" ? (
                        <span className="absolute bottom-1 right-1 rounded-full bg-black/60 p-0.5 text-white">
                          <Play className="h-2.5 w-2.5 fill-current" />
                        </span>
                      ) : null}
                    </span>
                  </span>
                </span>
                <span className="max-w-[68px] overflow-hidden text-ellipsis whitespace-nowrap text-center text-[11px] font-semibold text-emerald-950">
                  {latestStory.authorName}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {layout === "grid" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {local.map((item, index) => (
            <article key={item.id} className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-emerald-950">
              <button
                type="button"
                onClick={() => openAt(index)}
                className="group absolute inset-0 w-full text-left"
              >
                <Thumb
                  item={item}
                  width={600}
                  alt={item.caption || item.authorName}
                  className={`h-full w-full transition duration-500 group-hover:scale-105 ${
                    item.kind === "video" ? "object-cover" : "object-contain"
                  }`}
                  priority={index < 2}
                />
                <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                <span className="absolute bottom-2 left-2 right-2 line-clamp-2 text-[11px] font-bold text-white">
                  {item.caption || item.authorName}
                </span>
                {item.kind === "video" ? (
                  <span className="absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold text-white">
                    12s
                  </span>
                ) : null}
              </button>
              {itemMenu(item)}
            </article>
          ))}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {local.map((item, index) => {
            const liked = !!currentUserId && (item.currentUserLiked ?? (item.likes || []).includes(currentUserId));
            return (
              <article
                key={item.id}
                className="card card-hover animate-rise relative overflow-hidden"
                style={{ animationDelay: `${Math.min(index, 5) * 45}ms` }}
              >
                <div className="flex items-center gap-3 px-4 py-3">
                  <span className="story-ring rounded-full p-[2px]">
                    <span className="block rounded-full bg-white p-[2px]">
                      <Avatar src={item.authorAvatar} name={item.authorName} size={34} />
                    </span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 truncate text-sm font-bold text-emerald-950">
                      {item.authorName}
                      <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    </p>
                    <p className="truncate text-[11px] text-muted">
                      {item.badge || item.subtitle || "DEKUWEC member"}
                      {timeAgo(item.createdAt) ? ` · ${timeAgo(item.createdAt)}` : ""}
                    </p>
                  </div>
                  {itemMenu(item, "right-3 top-2")}
                  {item.kind === "video" ? (
                    <span className="ml-auto mr-10 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-black uppercase tracking-wide text-emerald-700">
                      {item.isStory ? "Story" : item.eventTitle ? "Event video" : "Video snap"}
                    </span>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => openAt(index)}
                  onDoubleClick={() => toggleLike(item)}
                  className="relative block aspect-[4/5] w-full overflow-hidden bg-emerald-950"
                >
                  <Thumb
                    item={item}
                    width={800}
                    alt={item.caption || item.authorName}
                    className={`h-full w-full transition duration-700 ${
                      item.kind === "video" ? "object-cover hover:scale-[1.03]" : "object-contain"
                    }`}
                    priority={index === 0}
                  />
                  {liked ? (
                    <Heart className="absolute right-3 top-3 h-5 w-5 fill-rose-500 text-rose-500 drop-shadow" />
                  ) : null}
                  <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur">
                    <Play className="h-3 w-3 fill-current" />
                    {item.isStory
                      ? "Story · 7 days"
                      : item.kind === "video"
                        ? item.eventTitle
                          ? "Watch event"
                          : "Watch snap"
                        : "View photo"}
                  </span>
                  {item.eventTitle ? (
                    <span className="absolute right-3 bottom-3 max-w-[55%] truncate rounded-full bg-emerald-900/80 px-2.5 py-1 text-[10px] font-bold text-lime-200 backdrop-blur">
                      {item.eventTitle}
                    </span>
                  ) : null}
                </button>

                {item.caption ? (
                  <p className="line-clamp-2 px-4 pt-3 text-sm leading-relaxed text-slate-600">{item.caption}</p>
                ) : null}

                {cardActions(item)}
              </article>
            );
          })}
        </div>
      )}

      {current ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/95 sm:p-6">
          <button
            type="button"
            onClick={close}
            aria-label="Close snaps"
            className="absolute inset-0 h-full w-full cursor-default"
          />

          <div className="relative z-10 flex h-[100dvh] w-full max-w-[440px] flex-col overflow-hidden bg-black sm:h-[86vh] sm:rounded-[2rem]">
            <div className="absolute inset-x-0 top-0 z-20 flex gap-1 p-2">
              {sequenceItems.map((entry, index) => (
                <span key={`bar-${entry.id}`} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
                  <span
                    className="block h-full rounded-full bg-white"
                    style={{
                      width:
                        index < sequenceIndex
                          ? "100%"
                          : index === sequenceIndex
                            ? `${progress}%`
                            : "0%",
                    }}
                  />
                </span>
              ))}
            </div>

            <div className="relative flex-1 overflow-hidden">
              <Media
                item={current}
                muted={muted}
                volume={volume}
                paused={paused}
                onEnded={() => step(1)}
                onProgress={setProgress}
                onToggleMute={() => setMuted((value) => !value)}
                onTogglePause={() => setPaused((value) => !value)}
                onAutoplayBlocked={() => setMuted(true)}
                compactMobileMedia={compactMobileMedia}
              />

              <span className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 to-transparent" />
              <span className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

              {burst === current.id ? (
                <Heart className="animate-heart pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 fill-rose-500 text-rose-500" />
              ) : null}

              <div className="absolute inset-x-0 top-0 z-20 flex items-center gap-2.5 px-4 pt-5">
                <Avatar src={current.authorAvatar} name={current.authorName} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 truncate text-sm font-bold text-white">
                    {current.authorName}
                    <BadgeCheck className="h-3.5 w-3.5 text-lime-300" />
                  </p>
                  <p className="truncate text-[11px] text-white/70">
                    {current.badge || current.subtitle || timeAgo(current.createdAt) || "DEKUWEC"}
                  </p>
                </div>
                {current.kind === "video" ? (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setMuted((value) => !value)}
                      aria-label={muted ? "Unmute video" : "Mute video"}
                      className={`flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-bold backdrop-blur transition ${
                        muted ? "bg-lime-300 text-emerald-950" : "bg-white/15 text-white hover:bg-white/25"
                      }`}
                    >
                      {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      <span className="hidden sm:inline">{muted ? "Tap for sound" : "Sound"}</span>
                    </button>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={muted ? 0 : volume}
                      onChange={(event) => {
                        const nextVolume = Number(event.target.value);
                        setVolume(nextVolume);
                        setMuted(nextVolume === 0);
                      }}
                      aria-label="Video volume"
                      className="h-8 w-12 accent-lime-300 sm:w-16"
                    />
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={close}
                  className="rounded-full bg-white/15 p-2 text-white backdrop-blur transition hover:bg-white/25"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {itemMenu(current, "right-3 top-16")}

              {/* Prominent hint when the browser blocked sound autoplay */}
              {current.kind === "video" && muted ? (
                <button
                  type="button"
                  onClick={() => setMuted(false)}
                  className="absolute left-1/2 top-[68px] z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-lime-300 px-3.5 py-2 text-[11px] font-black text-emerald-950 shadow-lg"
                >
                  <VolumeX className="h-3.5 w-3.5" /> Tap for sound
                </button>
              ) : null}

              <div className="absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-3">
                <ActionButton
                  label="Like"
                  count={current.likesCount ?? (current.likes || []).length}
                  active={!!currentUserId && (current.currentUserLiked ?? (current.likes || []).includes(currentUserId))}
                  onClick={() => toggleLike(current)}
                >
                  <Heart
                    className={`h-5 w-5 ${
                      currentUserId && (current.currentUserLiked ?? (current.likes || []).includes(currentUserId)) ? "fill-current" : ""
                    }`}
                  />
                </ActionButton>
                <ActionButton
                  label="Comment"
                  count={current.commentsCount ?? (current.comments || []).length}
                  onClick={(event) => {
                    event.stopPropagation();
                    setSheetFor(current.id);
                  }}
                >
                  <MessageCircle className="h-5 w-5" />
                </ActionButton>
                <ActionButton
                  label="Repost"
                  count={current.repostsCount ?? (current.reposts || []).length}
                  active={!!currentUserId && (current.currentUserReposted ?? (current.reposts || []).includes(currentUserId))}
                  onClick={() => toggleRepost(current)}
                >
                  <Repeat2 className="h-5 w-5" />
                </ActionButton>
                <ActionButton label="Share" onClick={() => share(current)}>
                  <Share2 className="h-5 w-5" />
                </ActionButton>
              </div>

              <div className="absolute inset-x-0 bottom-0 z-20 px-4 pb-[5.6rem] pr-20">
                {current.caption ? (
                  <p className="line-clamp-2 text-sm leading-snug text-white">{current.caption}</p>
                ) : null}
                {current.musicTrackUrl && current.musicTitle && current.musicArtist ? (
                  <a
                    href={current.musicTrackUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-[11px] font-semibold text-lime-200 hover:text-white"
                  >
                    ♫ {current.musicTitle} · {current.musicArtist} · Jamendo (CC BY)
                  </a>
                ) : null}
                {current.musicLicenseUrl ? (
                  <a
                    href={current.musicLicenseUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-2 text-[10px] font-medium text-white/70 underline underline-offset-2"
                  >
                    License
                  </a>
                ) : null}
                {current.href ? (
                  <a
                    href={current.href}
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-lime-300 hover:text-lime-200"
                  >
                    Open full details <ChevronRight className="h-3.5 w-3.5" />
                  </a>
                ) : null}
              </div>

              {/* Always-visible playback controls (44px touch targets) */}
              <div className="absolute inset-x-0 bottom-3 z-20 flex items-center justify-center gap-2 pr-20 pl-4">
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Previous story"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur transition hover:bg-black/70 active:scale-95"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPaused((value) => !value)}
                  aria-label={paused ? "Play" : "Pause"}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-emerald-950 shadow-lg transition hover:bg-white active:scale-95"
                >
                  {paused ? <Play className="h-5 w-5 fill-current" /> : <Pause className="h-5 w-5 fill-current" />}
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Next story"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur transition hover:bg-black/70 active:scale-95"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </div>

            {sheetFor === current.id ? (
              <div className="absolute inset-x-0 bottom-0 z-30 max-h-[62%] rounded-t-3xl bg-white shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <p className="text-sm font-black text-emerald-950">
                    Comments · {(current.comments || []).length}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSheetFor(null)}
                    className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
                    aria-label="Hide comments"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="max-h-56 space-y-3 overflow-y-auto px-4 py-3">
                  {(current.comments || []).length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500">
                      No comments yet. Start the conversation.
                    </p>
                  ) : (
                    (current.comments || []).map((entry, index) => (
                      <div key={entry.id || `${entry.clerkId}-${index}`} className="flex gap-2.5">
                        <Avatar name={entry.name} size={30} />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-emerald-950">{entry.name}</p>
                          <p className="break-words text-sm text-slate-600">{entry.text}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitComment(current);
                  }}
                  className="flex items-center gap-2 border-t border-slate-100 px-3 py-3"
                >
                  <input
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder="Add a comment..."
                    maxLength={280}
                    className="min-w-0 flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || sending}
                    className="rounded-full bg-emerald-700 p-2.5 text-white transition hover:bg-emerald-800 disabled:opacity-40"
                    aria-label="Post comment"
                  >
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </button>
                </form>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      <style jsx>{`
        @media (hover: hover) and (pointer: fine) {
          .campus-story-button:hover .campus-story-ring {
            transform: scale(1.05);
          }
        }

        .campus-story-button:active .campus-story-ring {
          transform: scale(0.95);
        }
      `}</style>
    </div>
  );
}
