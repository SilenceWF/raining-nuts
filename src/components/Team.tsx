"use client";
import type { Group } from "@/game/config";
import { GROUPS } from "@/game/config";
import type { Dict, Lang } from "@/game/i18n";
import { TEAMS } from "@/game/teams";

export function TeamBadge({ group, lang, short }: { group: Group | null | undefined; lang: Lang; short?: boolean }) {
  if (!group) return null;
  const m = TEAMS[group];
  return <span className={`tbadge t-${group}`}>{m.emoji} {short ? m.short[lang] : m.name[lang]}</span>;
}

/** just the little emoji, for list rows */
export function TeamDot({ group }: { group: Group | null | undefined }) {
  return group ? <i className={`tdot t-${group}`} aria-hidden>{TEAMS[group].emoji}</i> : null;
}

export function TeamPicker({ value, onChange, locked, t, lang }: { value: Group | null; onChange: (g: Group) => void; locked: boolean; t: Dict; lang: Lang }) {
  return (
    <div className="teampick">
      <div className="tp-title display">{locked ? t.teamYours : t.teamPick}</div>
      <div className="tp-cards" role="radiogroup" aria-label={t.teamPick}>
        {GROUPS.map((g) => {
          const m = TEAMS[g];
          return (
            <button key={g} type="button" role="radio" aria-checked={value === g} disabled={locked && value !== g}
              className={`tp-card t-${g} ${value === g ? "on" : ""}`} onClick={() => !locked && onChange(g)}>
              <span className="tp-emoji">{m.emoji}</span>
              <b className="display">{m.name[lang]}</b>
              <small>{g === "nuts" ? t.teamNutsBlurb : t.teamFruitsBlurb}</small>
            </button>
          );
        })}
      </div>
      <small className="tp-note">{locked ? "🔒 " + t.teamLocked : t.teamPickSub}</small>
    </div>
  );
}
