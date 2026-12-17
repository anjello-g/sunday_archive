// Sunday Archive — occasion tags and seasonal ordering (style plan section 3).
// The catalog separates the LOOK (family) from the OCCASION (a tag: christmas,
// thanksgiving, newyear, valentine, lunar-new-year, halloween — everyday by
// default). Nothing is ever hidden, only reordered: the Holiday roll leads
// during each occasion's window and sits last the rest of the year. Inside it
// the season's occasion leads: Christmas and New Year from December 1,
// Thanksgiving from October 20 to the fourth Thursday of November, Halloween
// through October, Valentine from January 24 to February 14, and Lunar New
// Year from January 20 to February 15.

import type { TemplateFile } from "@/types";

export type Occasion =
  | "everyday"
  | "christmas"
  | "thanksgiving"
  | "newyear"
  | "valentine"
  | "lunar-new-year"
  | "halloween";
export type OccasionFilter = "all" | "everyday" | "holidays";

const OCCASION_TAGS: Record<string, Occasion> = {
  christmas: "christmas",
  thanksgiving: "thanksgiving",
  newyear: "newyear",
  valentine: "valentine",
  "lunar-new-year": "lunar-new-year",
  halloween: "halloween",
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

/** February 14. */
export function valentinesDayOf(year: number): Date {
  return new Date(year, 1, 14);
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

/** January 24 to Valentine's Day. */
export function valentineLeads(now: Date): boolean {
  const m = now.getMonth();
  const d = now.getDate();
  return (m === 0 && d >= 24) || (m === 1 && d <= 14);
}

/** January 20 to mid February: LNY falls between January 21 and February 20,
 * so this window covers every possible date plus a lead-up. */
export function lunarNewYearLeads(now: Date): boolean {
  const m = now.getMonth();
  const d = now.getDate();
  return (m === 0 && d >= 20) || (m === 1 && d <= 15);
}

/** All of October. */
export function halloweenLeads(now: Date): boolean {
  return now.getMonth() === 9;
}

/** Does the Holiday roll lead right now (any occasion's window)? */
export function holidayRollLeads(now: Date): boolean {
  return (
    isHolidaySeason(now) ||
    valentineLeads(now) ||
    lunarNewYearLeads(now) ||
    halloweenLeads(now)
  );
}

/** Order the family groups: Holiday first in a season window, last otherwise. */
export function orderFamilies<T extends { family: { id: string } }>(groups: T[], now: Date): T[] {
  const holiday = groups.filter((g) => g.family.id === "holiday");
  if (holiday.length === 0) return groups;
  const rest = groups.filter((g) => g.family.id !== "holiday");
  return holidayRollLeads(now) ? [...holiday, ...rest] : [...rest, ...holiday];
}

/** Order one family's templates by the season's lead group. Overlapping
 * windows both lead (late January features Valentine and Lunar New Year). */
export function orderTemplates<T extends TemplateFile>(templates: T[], now: Date): T[] {
  const lead = (t: T): boolean => {
    const o = occasionOf(t);
    if (christmasLeads(now) && (o === "christmas" || o === "newyear")) return true;
    if (thanksgivingLeads(now) && o === "thanksgiving") return true;
    if (valentineLeads(now) && o === "valentine") return true;
    if (lunarNewYearLeads(now) && o === "lunar-new-year") return true;
    if (halloweenLeads(now) && o === "halloween") return true;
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
    valentineLeads,
    lunarNewYearLeads,
    halloweenLeads,
    holidayRollLeads,
    orderFamilies,
    orderTemplates,
    filterByOccasion,
  };
}
