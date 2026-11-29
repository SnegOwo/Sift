import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { GitHubProfile } from "../../shared/types";
import { getUserProfile } from "../api";
import { compactNumber } from "../lib/format";
import { IconArrowUpRight, IconLoader } from "./Icons";

const cache = new Map<string, GitHubProfile>();

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function UserHoverCard({
  login,
  children,
}: {
  login: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<GitHubProfile | null>(
    cache.get(login.toLowerCase()) ?? null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [position, setPosition] = useState({ left: 12, top: 12 });

  const trigger = useRef<HTMLSpanElement | null>(null);
  const openTimer = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);
  const card = useRef<HTMLDivElement | null>(null);

  const clearTimers = () => {
    if (openTimer.current) window.clearTimeout(openTimer.current);
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    openTimer.current = null;
    closeTimer.current = null;
  };

  const place = () => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(284, window.innerWidth - 24);
    const height = card.current?.offsetHeight ?? 250;
    const preferRight = rect.right + width + 14 < window.innerWidth;
    const rawLeft = preferRight
      ? rect.right + 10
      : rect.left - width - 10;
    const left = clamp(
      rawLeft,
      12,
      Math.max(12, window.innerWidth - width - 12),
    );
    const top = clamp(
      rect.top - 8,
      12,
      Math.max(12, window.innerHeight - height - 12),
    );
    setPosition({ left, top });
  };

  const show = () => {
    clearTimers();
    openTimer.current = window.setTimeout(() => {
      place();
      setOpen(true);
      if (!profile && !loading) {
        setLoading(true);
        const key = login.toLowerCase();
        getUserProfile(login)
          .then((result) => {
            cache.set(key, result);
            setProfile(result);
            setError(null);
          })
          .catch((reason: unknown) => {
            setError(
              reason instanceof Error
                ? reason.message
                : "That profile is unavailable.",
            );
          })
          .finally(() => setLoading(false));
      }
    }, 150);
  };

  const hide = () => {
    if (openTimer.current) window.clearTimeout(openTimer.current);
    openTimer.current = null;
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(false), 160);
  };

  useLayoutEffect(() => {
    if (open) place();
  }, [open, loading, profile, error]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onResize = () => place();
    const onScroll = () => setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  useEffect(() => {
    setProfile(cache.get(login.toLowerCase()) ?? null);
    setError(null);
  }, [login]);

  useEffect(
    () => () => {
      clearTimers();
    },
    [],
  );

  const joined = profile
    ? new Intl.DateTimeFormat(undefined, {
        month: "short",
        year: "numeric",
      }).format(new Date(profile.createdAt))
    : null;

  return (
    <>
      <span
        ref={trigger}
        className="user-hover"
        tabIndex={0}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={() => {
          show();
        }}
        onBlur={hide}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            place();
            setOpen(true);
          }
        }}
      >
        {children}
      </span>

      {open
        ? createPortal(
            <div
              ref={card}
              className="profile-card"
              style={{ left: position.left, top: position.top }}
              role="dialog"
              aria-label={`GitHub profile for ${login}`}
              onMouseEnter={show}
              onMouseLeave={hide}
              onFocus={show}
              onBlur={hide}
            >
              {loading && !profile ? (
                <div className="profile-card__loading">
                  <span className="profile-avatar profile-avatar--skeleton" />
                  <span className="skeleton skeleton--line" style={{ width: 120 }} />
                  <span className="skeleton skeleton--line" style={{ width: 170 }} />
                  <span className="skeleton skeleton--line" style={{ width: 200 }} />
                </div>
              ) : error ? (
                <p className="profile-card__error">{error}</p>
              ) : profile ? (
                <>
                  <div className="profile-card__top">
                    <img
                      className="profile-avatar"
                      src={profile.avatarUrl}
                      alt=""
                      width={58}
                      height={58}
                    />
                    <div className="profile-card__identity">
                      <strong>{profile.name || profile.login}</strong>
                      <span className="mono">@{profile.login}</span>
                    </div>
                    <a
                      className="icon-button"
                      href={profile.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${login} on GitHub`}
                    >
                      <IconArrowUpRight size={14} />
                    </a>
                  </div>

                  {profile.bio ? (
                    <p className="profile-card__bio">{profile.bio}</p>
                  ) : null}

                  <div className="profile-card__stats">
                    <span>
                      <strong className="mono">
                        {compactNumber(profile.followers)}
                      </strong>{" "}
                      followers
                    </span>
                    <span>
                      <strong className="mono">
                        {compactNumber(profile.publicRepos)}
                      </strong>{" "}
                      repos
                    </span>
                    <span>
                      <strong className="mono">
                        {compactNumber(profile.following)}
                      </strong>{" "}
                      following
                    </span>
                  </div>

                  <div className="profile-card__meta">
                    {profile.company ? <span>{profile.company}</span> : null}
                    {profile.location ? <span>{profile.location}</span> : null}
                    {joined ? <span>Joined {joined}</span> : null}
                  </div>

                  <a
                    className="profile-card__link"
                    href={profile.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View GitHub profile
                    <IconArrowUpRight size={11} />
                  </a>
                </>
              ) : (
                <div className="profile-card__loading">
                  <IconLoader size={14} />
                  <span>Loading profile…</span>
                </div>
              )}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
