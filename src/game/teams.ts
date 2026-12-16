import type { Group, Skin } from "./config";
import type { Lang } from "./i18n";

export interface TeamMeta { emoji: string; color: string; dark: string; name: Record<Lang, string>; short: Record<Lang, string> }

/** Team look: used by the badges, lists, in-game HUD and the share card. */
export const TEAMS: Record<Group, TeamMeta> = {
  nuts: { emoji: "🥜", color: "#e8a24a", dark: "#7a3f12", name: { en: "Team Nuts", el: "Ομάδα Ξηροί Καρποί" }, short: { en: "Nuts", el: "Ξηροί Καρποί" } },
  fruits: { emoji: "🍑", color: "#ff6f9c", dark: "#8a1d4a", name: { en: "Team Fruits", el: "Ομάδα Αποξ. Φρούτα" }, short: { en: "Fruits", el: "Αποξ. Φρούτα" } },
};

/** which items fall: the final mixes both teams' items, everything else uses the player's own team */
export const skinFor = (phase: string | undefined, group: Group | null | undefined): Skin =>
  phase === "final" ? "mixed" : group ?? "mixed";

/** candy-stripe colours for the wave banner / progress bar */
export const STRIPES: Record<Skin, [string, string]> = {
  nuts: ["#b5651d", "#ffe6bd"],
  fruits: ["#e8386f", "#ffe0ee"],
  mixed: ["#e8283f", "#ffffff"],
};
