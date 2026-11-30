import { useEffect, useMemo, useState } from "react";
import type {
  ActivityResponse,
  InboxItem,
  OpencodeStatus,
  RepoMapping,
} from "../../shared/types";
import type { BackgroundSettings } from "../lib/background";
import { BACKGROUND_PRESET_IMAGE } from "../lib/background";
import { ActivityGraph } from "./ActivityGraph";
import type { Health, SettingsResponse, StartupStatus } from "../api";
import {
  autoMapFolders,
  getSettings,
  getStartup,
  saveSettings,
  setStartup,
  validateFolder,
} from "../api";
import {
  IconActivity,
  IconAlert,
  IconArrowUpRight,
  IconCheck,
  IconFolder,
  IconGitBranch,
  IconImage,
  IconKeyboard,
  IconMoon,
  IconPower,
  IconRefresh,
  IconSun,
  IconTerminal,
  IconX,
} from "./Icons";
import { Keycap, Spinner } from "./Primitives";

interface Row {
  repo: string;
  path: string;
  valid: boolean | null;
  isGit: boolean | null;
  checking?: boolean;
}

interface Props {
  settings: SettingsResponse | null;
  health: Health | null;
  items: InboxItem[];
  activity: ActivityResponse | null;
  activityLoading: boolean;
  activityError: string | null;
  background: BackgroundSettings;
  backgroundBusy: boolean;
  backgroundError: string | null;
  opencode: OpencodeStatus;
  startingOpencode: boolean;
  theme: "dark" | "light";
  onSaved: (settings: SettingsResponse) => void;
  onBackgroundChange: (patch: Partial<BackgroundSettings>) => void;
  onBackgroundUpload: (file: File) => void;
  onBackgroundPreset: () => void;
  onStartOpencode: () => void;
  onTheme: (theme: "dark" | "light") => void;
  onBack: () => void;
}

function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="range-field">
      <span className="range-field__head">
        <span>{label}</span>
        <output className="mono">{value}</output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function rowsFromMappings(mappings: RepoMapping[]): Row[] {
  return mappings.map((mapping) => ({
    repo: mapping.repo,
    path: mapping.path,
    valid: mapping.exists,
    isGit: mapping.isGit,
  }));
}

function MappingRow({
  row,
  index,
  onChange,
  onBlurPath,
  onRemove,
}: {
  row: Row;
  index: number;
  onChange: (patch: Partial<Row>) => void;
  onBlurPath: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="mapping-row">
      <div className="mapping-row__index mono">{String(index + 1).padStart(2, "0")}</div>
      <div className="mapping-row__fields">
        <label className="field">
          <span className="field__label">Repository</span>
          <input
            className="input mono"
            value={row.repo}
            list="repo-suggestions"
            onChange={(event) => onChange({ repo: event.target.value })}
            placeholder="owner/name"
            spellCheck={false}
          />
        </label>
        <label className="field field--path">
          <span className="field__label">Local folder</span>
          <input
            className="input mono"
            value={row.path}
            onChange={(event) =>
              onChange({ path: event.target.value, valid: null })
            }
            onBlur={onBlurPath}
            placeholder="/absolute/path/to/checkout"
            spellCheck={false}
          />
        </label>
        <div className="mapping-row__status" aria-live="polite">
          {row.checking ? (
            <span className="mapping-status mapping-status--checking">
              <Spinner size={11} /> checking
            </span>
          ) : row.valid === true && row.isGit === true ? (
            <span className="mapping-status mapping-status--ok">
              <IconCheck size={11} /> git repo
            </span>
          ) : row.valid === true && row.isGit === false ? (
            <span className="mapping-status mapping-status--warn">
              <IconAlert size={11} /> no .git
            </span>
          ) : row.valid === false ? (
            <span className="mapping-status mapping-status--bad">
              <IconAlert size={11} /> not found
            </span>
          ) : (
            <span className="mapping-status mapping-status--idle">not checked</span>
          )}
        </div>
      </div>
      <button
        type="button"
        className="icon-button mapping-row__remove"
        onClick={onRemove}
        aria-label={`Remove mapping ${index + 1}`}
      >
        <IconX size={14} />
      </button>
    </div>
  );
}

export function SettingsView({
  settings,
  health,
  items,
  activity,
  activityLoading,
  activityError,
  background,
  backgroundBusy,
  backgroundError,
  opencode,
  startingOpencode,
  theme,
  onSaved,
  onBackgroundChange,
  onBackgroundUpload,
  onBackgroundPreset,
  onStartOpencode,
  onTheme,
  onBack,
}: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [refreshSeconds, setRefreshSeconds] = useState(120);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mappingBusy, setMappingBusy] = useState(false);
  const [mapSession, setMapSession] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startup, setStartupStatus] = useState<StartupStatus | null>(null);
  const [startupBusy, setStartupBusy] = useState(false);
  const [startupError, setStartupError] = useState<string | null>(null);

  useEffect(() => {
    getStartup()
      .then(setStartupStatus)
      .catch((reason: unknown) =>
        setStartupError(
          reason instanceof Error
            ? reason.message
            : "Windows startup could not be checked.",
        ),
      );
  }, []);

  useEffect(() => {
    if (!settings) return;
    setRows(rowsFromMappings(settings.mappings));
    setRefreshSeconds(settings.refreshSeconds);
    setDirty(false);
  }, [settings]);

  const suggestions = useMemo(
    () => [...new Set(items.map((item) => item.repo))].sort(),
    [items],
  );

  function patch(index: number, patchValue: Partial<Row>) {
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patchValue } : row,
      ),
    );
    setDirty(true);
    setMessage(null);
  }

  async function toggleStartup() {
    if (!startup?.supported || startupBusy) return;
    setStartupBusy(true);
    setStartupError(null);
    try {
      const next = await setStartup(!startup.enabled);
      setStartupStatus(next);
      if (next.error) setStartupError(next.error);
    } catch (reason) {
      setStartupError(
        reason instanceof Error
          ? reason.message
          : "Windows startup could not be changed.",
      );
    } finally {
      setStartupBusy(false);
    }
  }

  async function checkPath(index: number) {
    const row = rows[index];
    if (!row?.path.trim()) {
      patch(index, { valid: null, isGit: null });
      return;
    }
    patch(index, { checking: true });
    try {
      const result = await validateFolder(row.path);
      setRows((current) =>
        current.map((entry, rowIndex) =>
          rowIndex === index
            ? {
                ...entry,
                valid: result.valid,
                isGit: result.isGit,
                checking: false,
              }
            : entry,
        ),
      );
    } catch {
      setRows((current) =>
        current.map((entry, rowIndex) =>
          rowIndex === index
            ? { ...entry, valid: false, isGit: false, checking: false }
            : entry,
        ),
      );
    }
  }

  async function autoMap() {
    setMappingBusy(true);
    setError(null);
    setMessage(null);
    setMapSession(null);
    try {
      const result = await autoMapFolders();
      const next = await getSettings();
      onSaved(next);
      setRows(rowsFromMappings(next.mappings));
      setDirty(false);

      const parts: string[] = [];
      if (result.mapped.length > 0) {
        parts.push(
          `Mapped ${result.mapped.length} repositor${
            result.mapped.length === 1 ? "y" : "ies"
          } from ${result.root}`,
        );
      }
      if (result.unresolved.length > 0) {
        parts.push(
          `${result.unresolved.length} still need a folder: ${result.unresolved.join(", ")}`,
        );
      }
      if (result.agentError) parts.push(result.agentError);
      setMessage(parts.join(" · ") || "Everything is already mapped.");
      if (result.session?.webUrl) setMapSession(result.session.webUrl);
    } catch (mapError) {
      setError(
        mapError instanceof Error
          ? mapError.message
          : "The folder mapper could not finish.",
      );
    } finally {
      setMappingBusy(false);
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    setMessage(null);
    const incomplete = rows.some(
      (row) => Boolean(row.repo.trim()) !== Boolean(row.path.trim()),
    );
    if (incomplete) {
      setError("Each mapping needs both an owner/name repository and a local folder.");
      setSaving(false);
      return;
    }

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const repo = row.repo.trim();
      const folder = row.path.trim();
      if (!repo || !folder) continue;
      const result = await validateFolder(folder);
      if (!result.valid || !result.isGit) {
        setRows((current) =>
          current.map((entry, rowIndex) =>
            rowIndex === index
              ? { ...entry, valid: result.valid, isGit: result.isGit }
              : entry,
          ),
        );
        setError(
          `${repo} must point to the repository root — the folder that contains .git.`,
        );
        setSaving(false);
        return;
      }
    }

    const repoMappings: Record<string, string> = {};
    for (const row of rows) {
      const repo = row.repo.trim();
      const folder = row.path.trim();
      if (!repo || !folder) continue;
      repoMappings[repo] = folder;
    }

    try {
      const next = await saveSettings({ repoMappings, refreshSeconds });
      onSaved(next);
      setRows(rowsFromMappings(next.mappings));
      setDirty(false);
      setMessage("Settings saved.");
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Could not save settings.",
      );
    } finally {
      setSaving(false);
    }
  }

  const tokenLabel =
    health?.tokenSource === "environment"
      ? "GITHUB_TOKEN from .env"
      : health?.tokenSource === "Windows vault"
        ? "Windows credential vault"
        : health?.tokenSource === "gh CLI"
          ? "gh auth token (fallback)"
          : health?.tokenError
            ? health.tokenError
            : "Checking…";

  return (
    <div className="settings">
      <header className="settings__header">
        <div>
          <p className="eyebrow">Configuration</p>
          <h1>Settings</h1>
          <p className="settings__subtitle">
            Sift is local-first. GitHub data is fetched by the Node process, and
            OpenCode sessions open in the folders you map here.
          </p>
        </div>
        <div className="settings__header-actions">
          <button type="button" className="button button--quiet" onClick={onBack}>
            Back to inbox
          </button>
          <button
            type="button"
            className={`button ${dirty ? "button--primary" : "button--quiet"}`}
            onClick={() => void save()}
            disabled={saving || !dirty}
          >
            {saving ? <Spinner size={13} /> : null}
            {dirty ? "Save changes" : "Save"}
          </button>
        </div>
      </header>

      {message ? <p className="settings__message">{message}</p> : null}
      {error ? <p className="form-error">{error}</p> : null}

      <div className="settings__grid">
        <section className="settings-card settings-card--wide">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <IconFolder size={16} />
            </span>
            <div>
              <h2>Repository folders</h2>
              <p>
                Sessions start in these folders so OpenCode can read the actual
                code and diff. Without a mapping, Sift can show the item but the
                agent cannot work on it.
              </p>
            </div>
          </div>

          <div className="mapping-list">
            {rows.length === 0 ? (
              <div className="mapping-empty">
                <IconGitBranch size={18} />
                <p>
                  No folders mapped yet. Pick a repository from your inbox and
                  paste its local path.
                </p>
              </div>
            ) : (
              rows.map((row, index) => (
                <MappingRow
                  key={index}
                  row={row}
                  index={index}
                  onChange={(patchValue) => patch(index, patchValue)}
                  onBlurPath={() => void checkPath(index)}
                  onRemove={() => {
                    setRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
                    setDirty(true);
                  }}
                />
              ))
            )}
          </div>

          <div className="settings-card__foot">
            <button
              type="button"
              className="button button--primary button--small"
              onClick={() => void autoMap()}
              disabled={mappingBusy}
            >
              {mappingBusy ? <Spinner size={12} /> : <IconTerminal size={12} />}
              {mappingBusy ? "Mapping…" : "Map folders"}
            </button>
            <button
              type="button"
              className="button button--quiet button--small"
              onClick={() => {
                setRows((current) => [
                  ...current,
                  { repo: "", path: "", valid: null, isGit: null },
                ]);
                setDirty(true);
              }}
            >
              Add manually
            </button>
            <span className="settings-card__hint">
              Scans your projects folder for Git checkouts, prefers remotes,
              and asks OpenCode when names are close. Point each mapping at the
              folder containing <code>.git</code>.
            </span>
            {mapSession ? (
              <a
                className="text-button"
                href={mapSession}
                target="_blank"
                rel="noreferrer"
              >
                Open mapper session
                <IconArrowUpRight size={11} />
              </a>
            ) : null}
          </div>
        </section>

        <section className="settings-card settings-card--wide">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <IconImage size={16} />
            </span>
            <div>
              <h2>Background</h2>
              <p>
                Add a wallpaper behind the inbox, with ordered dithering and
                glass effects. Your Capy Rose T3 preset is included.
              </p>
            </div>
          </div>

          <div className="background-layout">
            <div
              className="background-preview"
              style={{
                backgroundImage:
                  background.mode === "preset"
                    ? `url("${BACKGROUND_PRESET_IMAGE}")`
                    : background.processedImage || background.sourceImage
                      ? `url("${background.processedImage || background.sourceImage}")`
                      : undefined,
                backgroundPosition: `${background.positionX}% ${background.positionY}%`,
              }}
            >
              <span className="background-preview__label">
                {background.mode === "preset"
                  ? "Capy Rose · your T3 preset"
                  : "Custom wallpaper"}
              </span>
              <div className="background-preview__actions">
                <button
                  type="button"
                  className="button button--small"
                  onClick={onBackgroundPreset}
                >
                  Use Capy Rose
                </button>
                <label className="button button--small background-upload">
                  Upload image
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) onBackgroundUpload(file);
                      event.currentTarget.value = "";
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="background-controls">
              <button
                type="button"
                className="switch-row background-switch"
                role="switch"
                aria-checked={background.enabled}
                onClick={() =>
                  onBackgroundChange({ enabled: !background.enabled })
                }
              >
                <span>Show background</span>
                <span className="switch" data-on={background.enabled}>
                  <span className="switch__thumb" />
                </span>
              </button>

              <div className="range-grid">
                <RangeField
                  label="Glass"
                  value={background.glass}
                  min={0}
                  max={100}
                  onChange={(glass) => onBackgroundChange({ glass })}
                />
                <RangeField
                  label="Panel blur"
                  value={background.glassBlur}
                  min={0}
                  max={30}
                  onChange={(glassBlur) => onBackgroundChange({ glassBlur })}
                />
                <RangeField
                  label="Image blur"
                  value={background.wallpaperBlur}
                  min={0}
                  max={24}
                  onChange={(wallpaperBlur) =>
                    onBackgroundChange({ wallpaperBlur })
                  }
                />
                <RangeField
                  label="Wallpaper"
                  value={Math.round(background.wallpaperOpacity * 100)}
                  min={10}
                  max={100}
                  onChange={(value) =>
                    onBackgroundChange({ wallpaperOpacity: value / 100 })
                  }
                />
                <RangeField
                  label="Saturation"
                  value={background.saturation}
                  min={0}
                  max={1.8}
                  step={0.05}
                  onChange={(saturation) =>
                    onBackgroundChange({ saturation })
                  }
                />
              </div>

              <div className="background-tint-row">
                <label className="background-color">
                  <span className="field__label">Tint</span>
                  <input
                    type="color"
                    value={background.tint}
                    onChange={(event) =>
                      onBackgroundChange({ tint: event.target.value })
                    }
                  />
                </label>
                <RangeField
                  label="Tint opacity"
                  value={Math.round(background.tintOpacity * 100)}
                  min={0}
                  max={80}
                  onChange={(value) =>
                    onBackgroundChange({ tintOpacity: value / 100 })
                  }
                />
              </div>

              <details className="background-advanced">
                <summary>Dither &amp; framing</summary>
                <div className="range-grid">
                  <RangeField
                    label="Cell size"
                    value={background.cell}
                    min={2}
                    max={10}
                    onChange={(cell) => onBackgroundChange({ cell })}
                  />
                  <RangeField
                    label="Strength"
                    value={background.strength}
                    min={0}
                    max={160}
                    onChange={(strength) =>
                      onBackgroundChange({ strength })
                    }
                  />
                  <RangeField
                    label="Brightness"
                    value={background.brightness}
                    min={0.5}
                    max={1.6}
                    step={0.01}
                    onChange={(brightness) =>
                      onBackgroundChange({ brightness })
                    }
                  />
                  <RangeField
                    label="Colors"
                    value={background.colorCount}
                    min={4}
                    max={32}
                    onChange={(colorCount) =>
                      onBackgroundChange({ colorCount })
                    }
                  />
                </div>

                <div className="background-inline">
                  <label className="field">
                    <span className="field__label">Palette</span>
                    <select
                      className="input"
                      value={background.palette}
                      onChange={(event) =>
                        onBackgroundChange({
                          palette: event.target.value as
                            | "capy-rose"
                            | "mono"
                            | "custom",
                        })
                      }
                    >
                      <option value="capy-rose">Capy Rose</option>
                      <option value="mono">Mono</option>
                      <option value="custom">Custom hex</option>
                    </select>
                  </label>
                  {background.palette === "custom" ? (
                    <label className="field background-custom-palette">
                      <span className="field__label">Custom palette</span>
                      <input
                        className="input mono"
                        value={background.customPalette}
                        onChange={(event) =>
                          onBackgroundChange({
                            customPalette: event.target.value,
                          })
                        }
                        placeholder="#EE8B86, #1A1A1A, #FDF8F7"
                        spellCheck={false}
                      />
                    </label>
                  ) : null}
                </div>

                <div className="range-grid">
                  <RangeField
                    label="Position X"
                    value={background.positionX}
                    min={0}
                    max={100}
                    onChange={(positionX) =>
                      onBackgroundChange({ positionX })
                    }
                  />
                  <RangeField
                    label="Position Y"
                    value={background.positionY}
                    min={0}
                    max={100}
                    onChange={(positionY) =>
                      onBackgroundChange({ positionY })
                    }
                  />
                </div>
                <p className="background-hint">
                  Dithering applies to uploaded images. The Capy Rose file is
                  already dithered; tint, blur and framing still apply.
                </p>
              </details>

              {backgroundBusy ? (
                <p className="background-status">
                  <Spinner size={11} /> Rendering dither…
                </p>
              ) : null}
              {backgroundError ? (
                <p className="form-error">{backgroundError}</p>
              ) : null}

              <div className="background-footer">
                <button
                  type="button"
                  className="button button--quiet button--small"
                  onClick={onBackgroundPreset}
                >
                  Reset to Capy Rose
                </button>
                <button
                  type="button"
                  className="button button--quiet button--small"
                  onClick={() => onBackgroundChange({ enabled: false })}
                  disabled={!background.enabled}
                >
                  Turn off
                </button>
                <span className="background-hint">
                  Stored in this browser only.
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="settings-card settings-card--wide">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <IconActivity size={16} />
            </span>
            <div>
              <h2>Your activity</h2>
              <p>
                GitHub contribution marks for the profile connected on this
                machine.
              </p>
            </div>
          </div>
          <ActivityGraph
            weeks={activity?.weeks ?? []}
            total={activity?.total}
            login={activity?.login}
            loading={activityLoading}
            error={activityError ?? activity?.error}
          />
        </section>

        <section className="settings-card">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <IconTerminal size={16} />
            </span>
            <div>
              <h2>OpenCode</h2>
              <p>The local background service and its web UI.</p>
            </div>
          </div>

          <div className="settings-status" data-state={opencode.state}>
            <span
              className={`mini-dot mini-dot--${
                opencode.state === "ready"
                  ? "ok"
                  : opencode.state === "error"
                    ? "bad"
                    : "idle"
              }`}
            />
            <span>
              {startingOpencode || opencode.state === "starting"
                ? "Starting"
                : opencode.state === "ready"
                  ? "Running"
                  : opencode.state === "error"
                    ? "Could not start"
                    : "Stopped"}
            </span>
            {opencode.version ? (
              <span className="mono settings-status__meta">v{opencode.version}</span>
            ) : null}
          </div>

          {opencode.error ? <p className="settings-card__error">{opencode.error}</p> : null}
          {opencode.url ? (
            <p className="settings-card__path mono">{opencode.url}</p>
          ) : null}

          <div className="settings-card__foot">
            <button
              type="button"
              className="button button--quiet button--small"
              onClick={onStartOpencode}
              disabled={startingOpencode}
            >
              {startingOpencode ? <Spinner size={12} /> : null}
              {opencode.state === "ready" ? "Recheck service" : "Start OpenCode"}
            </button>
            <span className="settings-card__hint">
              Uses <code>opencode serve --service</code>.
            </span>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <IconPower size={16} />
            </span>
            <div>
              <h2>Windows startup</h2>
              <p>Launch Sift and open the inbox when you sign in.</p>
            </div>
          </div>

          {!startup ? (
            <p className="settings-card__hint">Checking the Startup folder…</p>
          ) : startup.supported ? (
            <button
              type="button"
              className="switch-row"
              role="switch"
              aria-checked={startup.enabled}
              onClick={() => void toggleStartup()}
              disabled={startupBusy}
            >
              <span>Start Sift at login</span>
              <span className="switch" data-on={startup.enabled}>
                <span className="switch__thumb" />
              </span>
            </button>
          ) : (
            <p className="settings-card__hint">
              {startup.error ?? "Automatic startup is available on Windows only."}
            </p>
          )}

          {startupError ? (
            <p className="settings-card__error">{startupError}</p>
          ) : null}
          {startup?.enabled && startup.path ? (
            <p className="settings-card__path mono">{startup.path}</p>
          ) : null}
          <p className="settings-card__hint">
            Creates a user Startup shortcut that starts the local production
            server and opens the inbox. Nothing runs automatically until you
            turn this on.
          </p>
        </section>

        <section className="settings-card">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <IconRefresh size={16} />
            </span>
            <div>
              <h2>Inbox</h2>
              <p>How often Sift asks GitHub for changes.</p>
            </div>
          </div>

          <label className="field">
            <span className="field__label">Refresh interval</span>
            <select
              className="input"
              value={refreshSeconds}
              onChange={(event) => {
                setRefreshSeconds(Number(event.target.value));
                setDirty(true);
              }}
            >
              <option value={60}>Every minute</option>
              <option value={120}>Every 2 minutes</option>
              <option value={300}>Every 5 minutes</option>
              <option value={600}>Every 10 minutes</option>
            </select>
          </label>

          <div className="field">
            <span className="field__label">Theme</span>
            <div className="theme-choice">
              <button
                type="button"
                className="theme-card"
                data-active={theme === "light"}
                onClick={() => onTheme("light")}
              >
                <span className="theme-card__preview theme-card__preview--light">
                  <span />
                  <span />
                </span>
                <span className="theme-card__name">
                  <IconSun size={13} /> White
                </span>
              </button>
              <button
                type="button"
                className="theme-card"
                data-active={theme === "dark"}
                onClick={() => onTheme("dark")}
              >
                <span className="theme-card__preview theme-card__preview--dark">
                  <span />
                  <span />
                </span>
                <span className="theme-card__name">
                  <IconMoon size={13} /> Ink
                </span>
              </button>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <IconGitBranch size={16} />
            </span>
            <div>
              <h2>GitHub</h2>
              <p>Read-only access, proxied by the local server.</p>
            </div>
          </div>

          <dl className="settings-list">
            <div>
              <dt>Token</dt>
              <dd className={health?.tokenError ? "text-bad" : ""}>{tokenLabel}</dd>
            </div>
            <div>
              <dt>Browser exposure</dt>
              <dd>None — the token never leaves the Node process.</dd>
            </div>
            <div>
              <dt>Writes</dt>
              <dd>
                Sift never writes. The orchestrator must get explicit approval
                for edits, commits or GitHub actions.
              </dd>
            </div>
          </dl>

          <div className="settings-note">
            <IconAlert size={13} />
            <span>
              Search and notifications use your GitHub API quota. Sift caches
              responses for a few seconds to keep refreshes gentle.
            </span>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <IconKeyboard size={16} />
            </span>
            <div>
              <h2>Keyboard</h2>
              <p>Move through the inbox without reaching for the mouse.</p>
            </div>
          </div>

          <dl className="shortcut-list">
            <div>
              <dt>
                <Keycap>j</Keycap>
                <Keycap>k</Keycap>
              </dt>
              <dd>Move through items</dd>
            </div>
            <div>
              <dt>
                <Keycap>Enter</Keycap>
              </dt>
              <dd>Open the selected item</dd>
            </div>
            <div>
              <dt>
                <Keycap>a</Keycap>
              </dt>
              <dd>Ask OpenCode</dd>
            </div>
            <div>
              <dt>
                <Keycap>/</Keycap>
              </dt>
              <dd>Search the inbox</dd>
            </div>
            <div>
              <dt>
                <Keycap>r</Keycap>
              </dt>
              <dd>Refresh now</dd>
            </div>
            <div>
              <dt>
                <Keycap>Esc</Keycap>
              </dt>
              <dd>Close the detail pane</dd>
            </div>
          </dl>
        </section>
      </div>

      <datalist id="repo-suggestions">
        {suggestions.map((repo) => (
          <option value={repo} key={repo} />
        ))}
      </datalist>
    </div>
  );
}
