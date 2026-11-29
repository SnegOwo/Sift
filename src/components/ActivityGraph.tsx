import type { ActivityDay } from "../../shared/types";
import { compactNumber } from "../lib/format";

interface Props {
  weeks: ActivityDay[][];
  total?: number;
  login?: string | null;
  compact?: boolean;
  loading?: boolean;
  error?: string;
}

const MONTHS = new Intl.DateTimeFormat(undefined, { month: "short" });

function monthLabel(weeks: ActivityDay[][], index: number): string {
  const current = weeks[index]?.[0];
  if (!current) return "";
  const date = new Date(`${current.date}T00:00:00Z`);
  const previous = weeks[index - 1]?.[0];
  if (!previous) return MONTHS.format(date);
  const previousDate = new Date(`${previous.date}T00:00:00Z`);
  return date.getUTCMonth() === previousDate.getUTCMonth()
    ? ""
    : MONTHS.format(date);
}

export function ActivityGraph({
  weeks,
  total = 0,
  login,
  compact = false,
  loading = false,
  error,
}: Props) {
  const visibleWeeks = compact ? weeks.slice(-20) : weeks;

  if (loading) {
    const count = compact ? 20 : 53;
    return (
      <div
        className={`activity activity--loading ${compact ? "activity--compact" : ""}`}
        aria-busy="true"
        aria-label="Loading contribution activity"
      >
        <div className="activity-weeks">
          {Array.from({ length: count }, (_, weekIndex) => (
            <div className="activity-week" key={weekIndex}>
              {Array.from({ length: 7 }, (_, dayIndex) => (
                <span className="activity-cell" data-level="0" key={dayIndex} />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error || visibleWeeks.length === 0) {
    return (
      <p className="activity-empty">
        {error || "Contribution activity is unavailable."}
      </p>
    );
  }

  return (
    <div className={`activity ${compact ? "activity--compact" : ""}`}>
      <div className="activity-body">
        {!compact ? (
          <div className="activity-days" aria-hidden="true">
            <span />
            <span>Mon</span>
            <span />
            <span>Wed</span>
            <span />
            <span>Fri</span>
            <span />
          </div>
        ) : null}

        <div className="activity-main">
          {!compact ? (
            <div className="activity-months" aria-hidden="true">
              {visibleWeeks.map((_, index) => (
                <span className="activity-month" key={index}>
                  {monthLabel(visibleWeeks, index)}
                </span>
              ))}
            </div>
          ) : null}

          <div
            className="activity-weeks"
            role="img"
            aria-label={`${total} GitHub contributions in the last year${
              login ? ` for ${login}` : ""
            }`}
          >
            {visibleWeeks.map((week, weekIndex) => (
              <div className="activity-week" key={weekIndex}>
                {week.map((day) => (
                  <span
                    className="activity-cell"
                    data-level={day.level}
                    key={day.date}
                    title={`${day.count} contribution${day.count === 1 ? "" : "s"} on ${day.date}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {!compact ? (
        <div className="activity-foot">
          <span>
            <strong className="mono">{compactNumber(total)}</strong> contributions
            {login ? <span className="muted"> · @{login}</span> : null}
          </span>
          <span className="activity-legend" aria-hidden="true">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((level) => (
              <span
                className="activity-cell"
                data-level={level}
                key={level}
              />
            ))}
            <span>More</span>
          </span>
        </div>
      ) : null}
    </div>
  );
}
