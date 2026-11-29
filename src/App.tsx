import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import type {
  ActivityResponse,
  InboxItem,
  InboxResponse,
  InboxUser,
  InboxWarning,
  OpencodeStatus,
} from "../shared/types";
import {
  countUnread,
  emptyFilters,
  filterItems,
  flattenGroups,
  groupFor,
  groupItems,
  isLookerOnly,
  mergeItems,
  repositoryCounts,
  type InboxFilters,
  type InboxScope,
} from "../shared/inbox";
import {
  addLooker,
  getActivity,
  getHealth,
  getInbox,
  getLooker,
  getOpencodeStatus,
  getSettings,
  loadAllLooker,
  removeLooker,
  saveSettings,
  startOpencode,
  unloadAllLooker,
  type Health,
  type SettingsResponse,
} from "./api";
import type { AgentRun } from "./lib/agent";
import { emptyRun } from "./lib/agent";
import { notificationSignal, relativeTime } from "./lib/format";
import {
  PERSONAL_BACKGROUND,
  activeBackgroundImage,
  backgroundAppStyle,
  backgroundTint,
  loadBackground,
  saveBackground,
  targetPalette,
  wallpaperStyle,
  type BackgroundSettings,
} from "./lib/background";
import { ditherImage, fileToDataUrl, normalizeImage } from "./lib/dither";
import { LeftRail, type RailCounts } from "./components/LeftRail";
import { ItemList } from "./components/ItemList";
import { DetailPane } from "./components/DetailPane";
import { SettingsView } from "./components/SettingsView";
import { LookerComposer } from "./components/LookerComposer";
import {
  LookerList,
  type LookerKind,
  type LookerRecent,
} from "./components/LookerList";
import { CloseGesture } from "./components/CloseGesture";
import { LinearIssueDialog } from "./components/LinearIssueDialog";
import {
  IconFilter,
  IconLinear,
  IconRefresh,
  IconSearch,
  IconX,
} from "./components/Icons";
import { Keycap, Spinner } from "./components/Primitives";

type View = "inbox" | "settings";

const SCOPE_LABELS: Record<InboxScope, string> = {
  all: "Inbox",
  review: "Needs your review",
  work: "Your work",
  mentions: "Mentions & comments",
  merged: "Merged",
  looker: "Looker",
  unread: "Unread",
};

const HIDDEN_MERGED_KEY = "sift.merged.hidden.v1";

function loadHiddenMerged(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(HIDDEN_MERGED_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [view, setView] = useState<View>("inbox");
  const [items, setItems] = useState<InboxItem[]>([]);
  const [user, setUser] = useState<InboxUser | null>(null);
  const [warnings, setWarnings] = useState<InboxWarning[]>([]);
  const [dataError, setDataError] = useState<InboxResponse["error"]>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [filters, setFilters] = useState<InboxFilters>(emptyFilters);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const [settings, setSettings] = useState<SettingsResponse | null>(null);
  const [activity, setActivity] = useState<ActivityResponse | null>(null);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [lookerItems, setLookerItems] = useState<InboxItem[]>([]);
  const [lookerWarnings, setLookerWarnings] = useState<string[]>([]);
  const [lookerLoading, setLookerLoading] = useState(true);
  const [lookerRepos, setLookerRepos] = useState<string[]>([]);
  const [lookerManualIds, setLookerManualIds] = useState<string[]>([]);
  const [lookerBulkBusy, setLookerBulkBusy] = useState(false);
  const [lookerKind, setLookerKind] = useState<LookerKind>("all");
  const [lookerRecent, setLookerRecent] = useState<LookerRecent>("all");
  const [linearOpen, setLinearOpen] = useState(false);
  const [linearPrefill, setLinearPrefill] = useState<{
    title: string;
    description: string;
  } | null>(null);
  const [hiddenMerged, setHiddenMerged] = useState<string[]>(loadHiddenMerged);
  const [background, setBackground] = useState<BackgroundSettings>(() =>
    loadBackground(),
  );
  const [backgroundBusy, setBackgroundBusy] = useState(false);
  const [backgroundError, setBackgroundError] = useState<string | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [opencode, setOpencode] = useState<OpencodeStatus>({ state: "stopped" });
  const [startingOpencode, setStartingOpencode] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    const stored = localStorage.getItem("sift.theme.v2");
    return stored === "dark" ? "dark" : "light";
  });
  const [runs, setRuns] = useState<Record<string, AgentRun>>({});
  const [askSignal, setAskSignal] = useState(0);
  const [askForItem, setAskForItem] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const searchRef = useRef<HTMLInputElement | null>(null);
  const autoSelected = useRef(false);
  const startingRef = useRef(false);
  const processedBackgroundRef = useRef(background.processedSignature);

  const loadInbox = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    try {
      const response = await getInbox(force);
      setItems(response.items);
      setUser(response.user);
      setWarnings(response.warnings ?? []);
      setDataError(response.error);
      setFetchedAt(response.fetchedAt);
    } catch (error) {
      setDataError({
        code: "network",
        message:
          error instanceof Error
            ? error.message
            : "The local proxy could not reach GitHub.",
        hint: "Check the terminal running `npm run dev`, then try again.",
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadLooker = useCallback(async () => {
    setLookerLoading(true);
    try {
      const response = await getLooker();
      setLookerItems(response.items);
      setLookerWarnings(response.warnings);
      setLookerRepos(response.repos ?? []);
      setLookerManualIds(response.manualIds ?? []);
    } catch (error) {
      setLookerWarnings([
        error instanceof Error
          ? error.message
          : "The looker could not be loaded.",
      ]);
    } finally {
      setLookerLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInbox();
    void loadLooker();
    getSettings()
      .then(setSettings)
      .catch(() => {
        // The inbox can still work without saved settings.
      });
    getHealth()
      .then((result) => {
        setHealth(result);
        if (result.opencode) setOpencode(result.opencode);
      })
      .catch(() => {
        setHealth(null);
      });
    getOpencodeStatus()
      .then(setOpencode)
      .catch(() => {
        // Leave the calm "not running" state in place.
      });
  }, [loadInbox, loadLooker]);

  useEffect(() => {
    const timer = window.setInterval(
      () => void loadInbox(false),
      (settings?.refreshSeconds ?? 120) * 1000,
    );
    return () => window.clearInterval(timer);
  }, [loadInbox, settings?.refreshSeconds]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setActivityLoading(true);
      try {
        const result = await getActivity();
        if (cancelled) return;
        setActivity(result);
        setActivityError(result.error ?? null);
      } catch (error) {
        if (cancelled) return;
        setActivityError(
          error instanceof Error
            ? error.message
            : "Contribution activity is unavailable.",
        );
      } finally {
        if (!cancelled) setActivityLoading(false);
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 10 * 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    startingRef.current = startingOpencode;
  }, [startingOpencode]);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      if (startingRef.current) return;
      try {
        const status = await getOpencodeStatus();
        if (!cancelled) setOpencode(status);
      } catch {
        // Keep the last known state; the explicit Start button is still available.
      }
    };
    const timer = window.setInterval(() => void tick(), 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("sift.theme.v2", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", theme === "dark" ? "#0b0b0c" : "#ffffff");
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_MERGED_KEY, JSON.stringify(hiddenMerged));
    } catch {
      // Hiding merged PRs is a convenience only.
    }
  }, [hiddenMerged]);

  const applyTheme = useCallback((next: "dark" | "light") => {
    document.documentElement.dataset.theme = next;
    setTheme(next);
  }, []);

  const changeTheme = useCallback(
    (next: "dark" | "light", origin?: { x: number; y: number }) => {
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      if (!document.startViewTransition || reduceMotion) {
        applyTheme(next);
        return;
      }

      const x = origin?.x ?? window.innerWidth / 2;
      const y = origin?.y ?? window.innerHeight / 2;
      const radius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );

      try {
        const transition = document.startViewTransition(() => {
          flushSync(() => applyTheme(next));
        });
        transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${radius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 520,
                easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
                pseudoElement: "::view-transition-new(root)",
              },
            );
          })
          .catch(() => {
            // A newer theme change can cancel this one; the DOM is already updated.
          });
      } catch {
        applyTheme(next);
      }
    },
    [applyTheme],
  );

  useEffect(() => {
    saveBackground(background);
  }, [background]);

  const backgroundSignature = useMemo(
    () =>
      JSON.stringify({
        dither: background.dither,
        cell: background.cell,
        strength: background.strength,
        brightness: background.brightness,
        colorCount: background.colorCount,
        palette: background.palette,
        customPalette: background.customPalette,
      }),
    [
      background.dither,
      background.cell,
      background.strength,
      background.brightness,
      background.colorCount,
      background.palette,
      background.customPalette,
    ],
  );

  useEffect(() => {
    if (background.mode !== "custom" || !background.sourceImage) return;
    if (
      processedBackgroundRef.current === backgroundSignature &&
      background.processedImage
    ) {
      return;
    }

    let cancelled = false;
    setBackgroundBusy(true);
    setBackgroundError(null);
    const timer = window.setTimeout(async () => {
      try {
        const processed = background.dither
          ? await ditherImage(background.sourceImage!, {
              cell: background.cell,
              strength: background.strength,
              brightness: background.brightness,
              palette: targetPalette(background),
              dither: background.dither,
            })
          : background.sourceImage!;
        if (cancelled) return;
        processedBackgroundRef.current = backgroundSignature;
        setBackground((previous) => ({
          ...previous,
          processedImage: processed,
          processedSignature: backgroundSignature,
        }));
      } catch (error) {
        if (!cancelled) {
          setBackgroundError(
            error instanceof Error
              ? error.message
              : "The background could not be dithered.",
          );
        }
      } finally {
        if (!cancelled) setBackgroundBusy(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [background.mode, background.sourceImage, backgroundSignature, background.processedImage, background.dither, background.cell, background.strength, background.brightness, background.colorCount, background.palette, background.customPalette]);

  const backgroundImage = activeBackgroundImage(background);
  const backgroundActive = Boolean(background.enabled && backgroundImage);
  const appStyle = backgroundActive
    ? backgroundAppStyle(background, theme)
    : undefined;

  const allItems = useMemo(
    () => mergeItems([...items, ...lookerItems]),
    [items, lookerItems],
  );

  const inboxItems = useMemo(
    () =>
      allItems.filter(
        (item) =>
          !isLookerOnly(item) &&
          !(item.merged && hiddenMerged.includes(item.id)),
      ),
    [allItems, hiddenMerged],
  );
  const mergedItems = useMemo(
    () => inboxItems.filter((item) => item.merged),
    [inboxItems],
  );
  const openItems = useMemo(
    () => inboxItems.filter((item) => !item.merged),
    [inboxItems],
  );
  const groups = useMemo(
    () => groupItems(filterItems(inboxItems, filters)),
    [inboxItems, filters],
  );
  const visibleItems = useMemo(() => flattenGroups(groups), [groups]);
  const lookerBase = useMemo(
    () => filterItems(allItems, { ...filters, kinds: "all", recent: "all" }),
    [allItems, filters],
  );
  const lookerFiltered = useMemo(() => {
    const cutoff =
      lookerRecent === "all"
        ? 0
        : now - Number(lookerRecent) * 24 * 60 * 60 * 1000;
    return lookerBase.filter(
      (item) =>
        (lookerKind === "all" || item.kind === lookerKind) &&
        (Date.parse(item.updatedAt) || 0) >= cutoff,
    );
  }, [lookerBase, lookerKind, lookerRecent, now]);
  const navigableItems =
    filters.scope === "looker" ? lookerFiltered : visibleItems;
  const orderedItems = useMemo(
    () => flattenGroups(groupItems(openItems)),
    [openItems],
  );

  const counts: RailCounts = useMemo(
    () => ({
      all: openItems.length,
      review: openItems.filter((item) => groupFor(item) === "review").length,
      work: openItems.filter((item) => groupFor(item) === "work").length,
      mentions: openItems.filter((item) => groupFor(item) === "mentions").length,
      merged: mergedItems.length,
      looker: allItems.filter((item) => item.sources.includes("looker")).length,
      unread: countUnread(openItems),
    }),
    [allItems, mergedItems, openItems],
  );

  const notificationPulse = useMemo(() => {
    let attention = 0;
    let approved = 0;
    for (const item of openItems) {
      const signal = notificationSignal(item);
      if (signal?.tone === "bad") attention += 1;
      else if (signal?.tone === "ok") approved += 1;
    }
    if (attention === 0 && approved === 0) return null;
    const label = [
      attention > 0
        ? `${attention} notification${attention === 1 ? "" : "s"} ${
            attention === 1 ? "needs" : "need"
          } attention`
        : null,
      approved > 0
        ? `${approved} approved pull request${approved === 1 ? "" : "s"}`
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      tone: (attention > 0 ? "bad" : "ok") as "bad" | "ok",
      label,
    };
  }, [openItems]);

  const repos = useMemo(() => repositoryCounts(inboxItems), [inboxItems]);
  const selectedItem = useMemo(
    () => allItems.find((item) => item.id === selectedId) ?? null,
    [allItems, selectedId],
  );
  const selectedMapping = selectedItem
    ? (() => {
        const mappings = settings?.repoMappings ?? {};
        const wanted = selectedItem.repo.toLowerCase();
        const key = Object.keys(mappings).find(
          (candidate) => candidate.toLowerCase() === wanted,
        );
        return key ? mappings[key] : null;
      })()
    : null;

  useEffect(() => {
    if (view !== "inbox" || loading) return;
    if (selectedId && !allItems.some((item) => item.id === selectedId)) {
      setSelectedId(null);
      setDetailOpen(false);
      return;
    }
    if (
      !autoSelected.current &&
      !selectedId &&
      orderedItems.length > 0 &&
      window.matchMedia("(min-width: 1180px)").matches
    ) {
      autoSelected.current = true;
      setSelectedId(orderedItems[0].id);
      setDetailOpen(true);
    }
  }, [allItems, loading, orderedItems, selectedId, view]);

  useEffect(() => {
    if (view !== "inbox" || loading || !detailOpen) return;
    if (navigableItems.length === 0) return;
    if (
      !selectedId ||
      !navigableItems.some((item) => item.id === selectedId)
    ) {
      setSelectedId(navigableItems[0].id);
    }
  }, [detailOpen, loading, navigableItems, selectedId, view]);

  useEffect(() => {
    if (!selectedId || !detailOpen) return;
    const element = document.querySelector(
      `[data-item-id="${selectedId}"]`,
    );
    element?.scrollIntoView({ block: "nearest" });
  }, [selectedId, detailOpen]);

  useEffect(() => {
    document.title = counts.unread
      ? `(${counts.unread}) Sift · GitHub inbox`
      : "Sift · GitHub inbox";
  }, [counts.unread]);

  const updateRunFor = useCallback(
    (itemId: string) =>
      (updater: (previous: AgentRun) => AgentRun) => {
        setRuns((previous) => {
          const current = previous[itemId] ?? emptyRun(itemId);
          return { ...previous, [itemId]: updater(current) };
        });
      },
    [],
  );

  async function handleStartOpencode(): Promise<OpencodeStatus> {
    setStartingOpencode(true);
    setOpencode((previous) => ({ ...previous, state: "starting" }));
    try {
      const status = await startOpencode();
      setOpencode(status);
      return status;
    } catch (error) {
      const status: OpencodeStatus = {
        state: "error",
        error:
          error instanceof Error
            ? error.message
            : "OpenCode did not start. Try `opencode serve --service`.",
      };
      setOpencode(status);
      return status;
    } finally {
      setStartingOpencode(false);
    }
  }

  async function handleBackgroundUpload(file: File) {
    setBackgroundBusy(true);
    setBackgroundError(null);
    try {
      const raw = await fileToDataUrl(file);
      const source = await normalizeImage(raw);
      processedBackgroundRef.current = "";
      setBackground((previous) => ({
        ...previous,
        enabled: true,
        mode: "custom",
        sourceImage: source,
        processedImage: null,
        processedSignature: "",
      }));
    } catch (error) {
      setBackgroundBusy(false);
      setBackgroundError(
        error instanceof Error
          ? error.message
          : "That image could not be used.",
      );
    }
  }

  function handlePersonalBackground() {
    processedBackgroundRef.current = "";
    setBackgroundError(null);
    setBackground({ ...PERSONAL_BACKGROUND });
  }

  function handleBackgroundChange(patch: Partial<BackgroundSettings>) {
    setBackground((previous) => ({ ...previous, ...patch }));
  }

  async function handleAddLooker(reference: string) {
    const { item } = await addLooker(reference);
    setLookerItems((previous) => mergeItems([...previous, item]));
    setLookerManualIds((previous) =>
      previous.includes(item.id) ? previous : [...previous, item.id],
    );
    setLookerWarnings([]);
    return item;
  }

  async function handleRemoveLooker(item: InboxItem) {
    await removeLooker(item.repo, item.number);
    setLookerItems((previous) =>
      previous.filter((entry) => entry.id !== item.id),
    );
    setLookerManualIds((previous) =>
      previous.filter((id) => id !== item.id),
    );
    if (selectedId === item.id) {
      setSelectedId(null);
      setDetailOpen(false);
    }
  }

  const bulkLookerRepos = useMemo(() => {
    const wanted = new Set<string>();
    for (const item of lookerItems) wanted.add(item.repo);
    for (const repo of Object.keys(settings?.repoMappings ?? {})) {
      wanted.add(repo);
    }
    if (wanted.size === 0) {
      for (const entry of repos.slice(0, 8)) wanted.add(entry.repo);
    }
    return [...wanted];
  }, [lookerItems, repos, settings?.repoMappings]);

  async function handleLoadAllLooker() {
    if (lookerBulkBusy) return;
    setLookerBulkBusy(true);
    try {
      await loadAllLooker(bulkLookerRepos);
      await loadLooker();
      setFilters((current) => ({ ...current, scope: "looker" }));
    } catch (error) {
      setLookerWarnings([
        error instanceof Error
          ? error.message
          : "Open PRs and issues could not be loaded.",
      ]);
    } finally {
      setLookerBulkBusy(false);
    }
  }

  async function handleUnloadAllLooker() {
    if (lookerBulkBusy) return;
    setLookerBulkBusy(true);
    try {
      await unloadAllLooker();
      setLookerItems([]);
      setLookerRepos([]);
      setLookerManualIds([]);
      setLookerWarnings([]);
      setSelectedId(null);
      setDetailOpen(false);
    } catch (error) {
      setLookerWarnings([
        error instanceof Error
          ? error.message
          : "The looker could not be unloaded.",
      ]);
    } finally {
      setLookerBulkBusy(false);
    }
  }

  async function handleSaveMapping(repo: string, folder: string) {
    const next = await saveSettings({
      repoMappings: {
        ...(settings?.repoMappings ?? {}),
        [repo]: folder,
      },
      refreshSeconds: settings?.refreshSeconds ?? 120,
    });
    setSettings(next);
  }

  function openItem(item: InboxItem) {
    setSelectedId(item.id);
    setDetailOpen(true);
    setRailOpen(false);
    setView("inbox");
  }

  function openLinear(prefill: { title: string; description: string } | null = null) {
    setLinearPrefill(prefill);
    setLinearOpen(true);
  }

  function closeDetail() {
    autoSelected.current = true;
    setDetailOpen(false);
    setSelectedId(null);
  }

  function hideMerged(item: InboxItem) {
    setHiddenMerged((current) =>
      current.includes(item.id) ? current : [...current, item.id],
    );
    if (selectedId === item.id) closeDetail();
  }

  function showHiddenMerged() {
    setHiddenMerged([]);
  }

  function askAgent(item: InboxItem | null = selectedItem) {
    if (!item) return;
    setSelectedId(item.id);
    setDetailOpen(true);
    setAskForItem(item.id);
    setAskSignal((value) => value + 1);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (linearOpen) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;

      if (event.key === "Escape") {
        if (railOpen) {
          setRailOpen(false);
          return;
        }
        if (typing) {
          if (filters.query) setFilters((current) => ({ ...current, query: "" }));
          (target as HTMLInputElement | null)?.blur();
          return;
        }
        if (view === "settings") {
          setView("inbox");
          return;
        }
        if (filters.query) {
          setFilters((current) => ({ ...current, query: "" }));
          return;
        }
        if (detailOpen) closeDetail();
        return;
      }

      if (typing) return;

      if (event.key === "/") {
        event.preventDefault();
        if (view !== "inbox") setView("inbox");
        window.setTimeout(() => searchRef.current?.focus(), 0);
        return;
      }

      if (event.key === "r") {
        event.preventDefault();
        if (view === "inbox") void loadInbox(true);
        return;
      }

      if (view !== "inbox") return;

      if (event.key === "n") {
        event.preventDefault();
        setLinearPrefill(null);
        setLinearOpen(true);
        return;
      }

      if (event.key === "j" || event.key === "k") {
        event.preventDefault();
        if (navigableItems.length === 0) return;
        const currentIndex = selectedId
          ? navigableItems.findIndex((item) => item.id === selectedId)
          : -1;
        let nextIndex: number;
        if (currentIndex === -1) {
          nextIndex = event.key === "j" ? 0 : navigableItems.length - 1;
        } else {
          nextIndex =
            event.key === "j"
              ? Math.min(currentIndex + 1, navigableItems.length - 1)
              : Math.max(currentIndex - 1, 0);
        }
        const next = navigableItems[nextIndex];
        setSelectedId(next.id);
        setDetailOpen(true);
        return;
      }

      if (event.key === "Enter") {
        if (
          target?.closest("button, a, [role='button'], summary, [role='switch']")
        ) {
          return;
        }
        if (selectedId) {
          event.preventDefault();
          setDetailOpen(true);
        }
        return;
      }

      if (event.key === "a") {
        event.preventDefault();
        const targetItem = selectedItem ?? navigableItems[0];
        if (targetItem) askAgent(targetItem);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    detailOpen,
    filters.query,
    loadInbox,
    linearOpen,
    railOpen,
    selectedId,
    selectedItem,
    view,
    navigableItems,
  ]);

  const scopeLabel = SCOPE_LABELS[filters.scope];
  const lastUpdated = fetchedAt
    ? relativeTime(fetchedAt, now)
    : "not loaded";
  const visibleUnread = countUnread(navigableItems);
  const totalForScope =
    filters.scope === "all"
      ? openItems.length
      : filters.scope === "unread"
        ? counts.unread
        : counts[filters.scope];

  const detailVisible =
    view === "inbox" && selectedItem !== null && detailOpen;

  return (
    <>
      {backgroundActive ? (
        <div
          className="wallpaper"
          aria-hidden="true"
          style={wallpaperStyle(background)}
        >
          <span
            className="wallpaper__tint"
            style={{ background: backgroundTint(background, theme) }}
          />
        </div>
      ) : null}

      <div
        className="app"
        data-view={view}
        data-rail-open={railOpen}
        data-background={backgroundActive ? "true" : "false"}
        data-detail-open={detailVisible ? "true" : "false"}
        style={appStyle}
      >
        {railOpen ? (
        <button
          type="button"
          className="scrim scrim--rail"
          aria-label="Close navigation"
          onClick={() => setRailOpen(false)}
        />
      ) : null}

      <LeftRail
        user={user}
        counts={counts}
        filters={filters}
        repos={repos}
        view={view}
        theme={theme}
        opencode={opencode}
        startingOpencode={startingOpencode}
        activity={activity}
        activityLoading={activityLoading}
        lastUpdated={lastUpdated}
        refreshSeconds={settings?.refreshSeconds ?? 120}
        notification={notificationPulse}
        onScope={(scope) => {
          setFilters((current) => ({ ...current, scope }));
          setView("inbox");
          setRailOpen(false);
        }}
        onFilters={(patch) =>
          setFilters((current) => ({ ...current, ...patch }))
        }
        onSettings={() => {
          setView("settings");
          setRailOpen(false);
        }}
        onNewIssue={() => {
          openLinear();
          setRailOpen(false);
        }}
        onInbox={() => setView("inbox")}
        onTheme={(event) =>
          changeTheme(theme === "dark" ? "light" : "dark", {
            x: event.clientX,
            y: event.clientY,
          })
        }
        onStartOpencode={() => void handleStartOpencode()}
        onClose={railOpen ? () => setRailOpen(false) : undefined}
      />

      {view === "inbox" ? (
        <>
          <main className="main" aria-label="Inbox">
            <header className="list-header">
              <div className="list-header__top">
                <button
                  type="button"
                  className="icon-button list-header__filter"
                  onClick={() => setRailOpen(true)}
                  aria-label="Open navigation and filters"
                >
                  <IconFilter size={17} />
                </button>
                <div className="list-header__titles">
                  <p className="eyebrow list-header__kicker">GitHub · Live</p>
                  <h1>{scopeLabel}</h1>
                </div>

                <div className="list-header__actions">
                  <div className="search" data-active={Boolean(filters.query)}>
                    <IconSearch size={14} />
                    <input
                      ref={searchRef}
                      value={filters.query}
                      onChange={(event) =>
                        setFilters((current) => ({
                          ...current,
                          query: event.target.value,
                        }))
                      }
                      placeholder="Search title, repo, author"
                      aria-label="Search the inbox"
                      spellCheck={false}
                    />
                    {filters.query ? (
                      <button
                        type="button"
                        className="search__clear"
                        onClick={() =>
                          setFilters((current) => ({ ...current, query: "" }))
                        }
                        aria-label="Clear search"
                      >
                        <IconX size={12} />
                      </button>
                    ) : (
                      <Keycap>/</Keycap>
                    )}
                  </div>

                  <button
                    type="button"
                    className="icon-button icon-button--bordered"
                    onClick={() => openLinear()}
                    title="Create a Linear issue"
                    aria-label="Create a Linear issue"
                  >
                    <IconLinear size={15} />
                  </button>

                  <button
                    type="button"
                    className="icon-button icon-button--bordered"
                    onClick={() => void loadInbox(true)}
                    disabled={refreshing}
                    title="Refresh inbox (r)"
                    aria-label="Refresh inbox"
                  >
                    {refreshing ? (
                      <Spinner size={14} />
                    ) : (
                      <IconRefresh size={15} className="refresh-icon" />
                    )}
                  </button>
                </div>
              </div>

              <div className="list-header__sub">
                {filters.scope === "looker" ? (
                  <>
                    <span>
                      <span className="mono">{navigableItems.length}</span> looked
                    </span>
                    <span className="list-header__sep">·</span>
                    <span>
                      {lookerRecent === "all"
                        ? "all time"
                        : `last ${lookerRecent} days`}
                    </span>
                    <span className="list-header__sep">·</span>
                    <span title={fetchedAt ?? undefined}>
                      updated <span className="mono">{lastUpdated}</span>
                    </span>
                  </>
                ) : filters.scope === "merged" ? (
                  <>
                    <span>
                      <span className="mono">{navigableItems.length}</span> merged
                    </span>
                    <span className="list-header__sep">·</span>
                    <span title={fetchedAt ?? undefined}>
                      updated <span className="mono">{lastUpdated}</span>
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      <span className="mono">{navigableItems.length}</span> visible
                      {totalForScope !== navigableItems.length ? (
                        <span className="muted"> of {totalForScope}</span>
                      ) : null}
                    </span>
                    <span className="list-header__sep">·</span>
                    <span>
                      <span className="mono">{visibleUnread}</span> unread
                    </span>
                    <span className="list-header__sep">·</span>
                    <span title={fetchedAt ?? undefined}>
                      updated <span className="mono">{lastUpdated}</span>
                    </span>
                  </>
                )}
                {filters.repo ? (
                  <>
                    <span className="list-header__sep">·</span>
                    <button
                      type="button"
                      className="active-filter"
                      onClick={() =>
                        setFilters((current) => ({ ...current, repo: null }))
                      }
                      title="Remove repository filter"
                    >
                      {filters.repo}
                      <IconX size={11} />
                    </button>
                  </>
                ) : null}
                {filters.recent !== "all" ? (
                  <>
                    <span className="list-header__sep">·</span>
                    <button
                      type="button"
                      className="active-filter"
                      onClick={() =>
                        setFilters((current) => ({ ...current, recent: "all" }))
                      }
                      title="Remove date filter"
                    >
                      last {filters.recent}d
                      <IconX size={11} />
                    </button>
                  </>
                ) : null}
                {filters.scope === "merged" && hiddenMerged.length > 0 ? (
                  <>
                    <span className="list-header__sep">·</span>
                    <button
                      type="button"
                      className="active-filter"
                      onClick={showHiddenMerged}
                      title="Show hidden merged pull requests"
                    >
                      Show {hiddenMerged.length} hidden
                    </button>
                  </>
                ) : null}
              </div>
            </header>

            {filters.scope === "looker" ? (
              <>
                <LookerComposer
                  onAdd={handleAddLooker}
                  warnings={lookerWarnings}
                  loading={lookerLoading}
                  onLoadAll={() => void handleLoadAllLooker()}
                  onUnloadAll={() => void handleUnloadAllLooker()}
                  bulkBusy={lookerBulkBusy}
                  reposCount={bulkLookerRepos.length}
                  canUnload={lookerItems.length > 0 || lookerRepos.length > 0}
                />
                <LookerList
                  items={lookerFiltered}
                  kinds={lookerKind}
                  recent={lookerRecent}
                  selectedId={selectedId}
                  manualIds={lookerManualIds}
                  loading={lookerLoading}
                  onKinds={setLookerKind}
                  onRecent={setLookerRecent}
                  onSelect={openItem}
                  onRemove={handleRemoveLooker}
                />
              </>
            ) : (
              <ItemList
                groups={groups}
                allItems={allItems}
                loading={loading}
                refreshing={refreshing}
                selectedId={selectedId}
                filters={filters}
                warnings={warnings}
                error={dataError}
                emptyEyebrow={filters.scope === "merged" ? "Merged" : undefined}
                emptyTitle={
                  filters.scope === "merged"
                    ? "No merged pull requests yet."
                    : undefined
                }
                emptyCopy={
                  filters.scope === "merged"
                    ? hiddenMerged.length > 0
                      ? `${hiddenMerged.length} merged PR${hiddenMerged.length === 1 ? " is" : "s are"} hidden.`
                      : "Your authored merged PRs will collect here, ready to reread."
                    : undefined
                }
                emptyActionLabel={
                  filters.scope === "merged"
                    ? hiddenMerged.length > 0
                      ? `Show ${hiddenMerged.length} hidden`
                      : "Refresh"
                    : undefined
                }
                onEmptyAction={
                  filters.scope === "merged" && hiddenMerged.length > 0
                    ? showHiddenMerged
                    : () => void loadInbox(true)
                }
                onDismiss={filters.scope === "merged" ? hideMerged : undefined}
                onSelect={openItem}
                onRefresh={() => void loadInbox(true)}
                onClearFilters={() => setFilters(emptyFilters)}
                onSettings={() => setView("settings")}
              />
            )}
          </main>

          <div
            className="detail-slot is-open"
          >
            {selectedItem && detailOpen ? (
              <DetailPane
                item={selectedItem}
                mapping={selectedMapping}
                run={runs[selectedItem.id]}
                opencode={opencode}
                startingOpencode={startingOpencode}
                askSignal={askSignal}
                askForItem={askForItem}
                onClose={closeDetail}
                onAsk={() => askAgent(selectedItem)}
                onRun={updateRunFor(selectedItem.id)}
                onStartOpencode={handleStartOpencode}
                onSaveMapping={handleSaveMapping}
                onSettings={() => setView("settings")}
                onCreateIssue={openLinear}
              />
            ) : null}
          </div>

          {selectedItem && detailOpen ? (
            <button
              type="button"
              className="scrim scrim--detail"
              aria-label="Close detail"
              onClick={closeDetail}
            />
          ) : null}

          {detailVisible ? <CloseGesture onClose={closeDetail} /> : null}
        </>
      ) : (
        <div className="settings-slot">
          <SettingsView
            settings={settings}
            health={health}
            items={allItems}
            activity={activity}
            activityLoading={activityLoading}
            activityError={activityError}
            background={background}
            backgroundBusy={backgroundBusy}
            backgroundError={backgroundError}
            opencode={opencode}
            startingOpencode={startingOpencode}
            theme={theme}
            onSaved={setSettings}
            onBackgroundChange={handleBackgroundChange}
            onBackgroundUpload={(file) => void handleBackgroundUpload(file)}
            onBackgroundPreset={handlePersonalBackground}
            onStartOpencode={() => void handleStartOpencode()}
            onTheme={(next) => changeTheme(next)}
            onBack={() => setView("inbox")}
          />
        </div>
      )}
      </div>

      <LinearIssueDialog
        open={linearOpen}
        prefill={linearPrefill}
        onClose={() => setLinearOpen(false)}
      />
    </>
  );
}
