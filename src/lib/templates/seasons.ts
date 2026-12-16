// Sunday Archive — occasion tags and seasonal ordering (style plan section 3).
// The catalog separates the LOOK (family) from the OCCASION (a tag: christmas,
// thanksgiving, newyear — everyday by default). Nothing is ever hidden, only
// reordered: the Holiday roll leads from November 1 to January 6 and sits
// last the rest of the year; inside it Christmas and New Year lead from
// December 1, and Thanksgiving leads from October 20 to the fourth Thursday
// of November.

import type { TemplateFile } from "@/types";

export type Occasion = "everyday" | "christmas" | "thanksgiving" | "newyear";
export type OccasionFilter = "all" | "everyday" | "holidays";

const OCCASION_TAGS: Record<string, Occasion> = {
  christmas: "christmas",
  thanksgiving: "thanksgiving",
  newyear: "newyear",
};

/** The template's occasion: a seasonal tag, or everyday. */
export function occasionOf(template: TemplateFile): Occasion {
  for (const tag of template.tags ?? []) {
    const hit = OCCASION_TAGS[tag];
    if (hit) return hit;
  }
  return "everyday";
}

/** Thanksgiving: the fourth Thursday of November. */
export function thanksgivingOf(year: number): Date {
  const first = new Date(year, 10, 1);
  const shift = (4 - first.getDay()) % 7; // to the first Thursday
  return new Date(year, 10, 1 + shift + 21);
}

/** November 1 to January 6, crossing the year boundary. */
export function isHolidaySeason(now: Date): boolean {
  const m = now.getMonth();
  const d = now.getDate();
  return m >= 10 || (m === 0 && d <= 6);
}

function thanksgivingLeads(now: Date): boolean {
  // October 20 up to and including the holiday itself.
  const t = thanksgivingOf(now.getFullYear());
  const start = new Date(now.getFullYear(), 9, 20);
  return now >= start && now <= t;
}

function christmasLeads(now: Date): boolean {
  // From December 1.
  return now.getMonth() === 11;
}

/** Order the family groups: Holiday first in its season, last otherwise. */
export function orderFamilies<T extends { family: { id: string } }>(groups: T[], now: Date): T[] {
  const holiday = groups.filter((g) => g.family.id === "holiday");
  if (holiday.length === 0) return groups;
  const rest = groups.filter((g) => g.family.id !== "holiday");
  return isHolidaySeason(now) ? [...holiday, ...rest] : [...rest, ...holiday];
}

/** Order one family's templates by the season's lead group. */
export function orderTemplates<T extends TemplateFile>(templates: T[], now: Date): T[] {
  const lead = (t: T): boolean => {
    const o = occasionOf(t);
    if (christmasLeads(now)) return o === "christmas" || o === "newyear";
    if (thanksgivingLeads(now)) return o === "thanksgiving";
    return false;
  };
  const leads = templates.filter(lead);
  if (leads.length === 0) return templates;
  return [...leads, ...templates.filter((t) => !lead(t))];
}

/** Filter by the occasion chips on the Select screen. */
export function filterByOccasion<T extends TemplateFile>(templates: T[], filter: OccasionFilter): T[] {
  if (filter === "all") return templates;
  if (filter === "everyday") return templates.filter((t) => occasionOf(t) === "everyday");
  return templates.filter((t) => occasionOf(t) !== "everyday");
}

// Dev-only: the pure ordering functions on window, so the checks can drive
// them with faked dates.
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  (window as any).__sundaySeasons = {
    occasionOf,
    thanksgivingOf,
    isHolidaySeason,
    orderFamilies,
    orderTemplates,
    filterByOccasion,
  };
}
