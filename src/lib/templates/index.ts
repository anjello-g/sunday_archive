import type {
  TemplateFile,
  TemplateIndex,
  Audience,
  Category,
  Family,
  PhotoGrade,
  AnyElement,
  Overlay,
  PhotoFrame,
} from "@/types";

// Built-in template IDs (and their JSON) are static build-time data.
import indexData from "@/data/templates/index.json";
import milkCloud from "@/data/templates/milk-cloud.json";
import cherryBlossom from "@/data/templates/cherry-blossom.json";
import seoulMono from "@/data/templates/seoul-mono.json";
import pinkPicnic from "@/data/templates/pink-picnic.json";
import bluePicnic from "@/data/templates/blue-picnic.json";
import ribbonFrill from "@/data/templates/ribbon-frill.json";
import lavenderDay from "@/data/templates/lavender-day.json";
import butterDots from "@/data/templates/butter-dots.json";
import mintDots from "@/data/templates/mint-dots.json";
import plainCream from "@/data/templates/plain-cream.json";
import y2kChrome from "@/data/templates/y2k-chrome.json";
import cafeDay from "@/data/templates/cafe-day.json";
import navyRoll from "@/data/templates/navy-roll.json";
import graphite from "@/data/templates/graphite.json";
import forestPlaid from "@/data/templates/forest-plaid.json";
import denimDays from "@/data/templates/denim-days.json";
import pitStop from "@/data/templates/pit-stop.json";
import sandNotes from "@/data/templates/sand-notes.json";
import midnightStars from "@/data/templates/midnight-stars.json";
import retroArcade from "@/data/templates/retro-arcade.json";
// New looks from the v2 mockup pack
import polaroid from "@/data/templates/polaroid.json";
import cinematic from "@/data/templates/cinematic.json";
import galleryFrame from "@/data/templates/gallery-frame.json";
import filmRoll from "@/data/templates/film-roll.json";
import contactSheet from "@/data/templates/contact-sheet.json";
import postcard from "@/data/templates/postcard.json";
import scrapbook from "@/data/templates/scrapbook.json";
import polaroidGrid from "@/data/templates/polaroid-grid.json";
import bigTitleGrid from "@/data/templates/big-title-grid.json";
import pastelRoundedSix from "@/data/templates/pastel-rounded-six.json";
// v3 trend pack (Pinterest-informed: coquette bows, disposable camera,
// light leak, lace, deco, opera, glacier, celestial, butterfly, circus,
// throwback, airmail)
import bowCoquette from "@/data/templates/bow-coquette.json";
import laceLetter from "@/data/templates/lace-letter.json";
import gummyBerry from "@/data/templates/gummy-berry.json";
import lightLeak from "@/data/templates/light-leak.json";
import disposableDate from "@/data/templates/disposable-date.json";
import vampRose from "@/data/templates/vamp-rose.json";
import poetPaper from "@/data/templates/poet-paper.json";
import neoDeco from "@/data/templates/neo-deco.json";
import operaRose from "@/data/templates/opera-rose.json";
import glacierBlue from "@/data/templates/glacier-blue.json";
import moonDust from "@/data/templates/moon-dust.json";
import butterflyGarden from "@/data/templates/butterfly-garden.json";
import circusStripe from "@/data/templates/circus-stripe.json";
import throwbackToy from "@/data/templates/throwback-toy.json";
import penPals from "@/data/templates/pen-pals.json";
// v4 pack: holiday (Christmas, Thanksgiving, New Year) + more aesthetics
import candyCaneBooth from "@/data/templates/candy-cane-booth.json";
import winterPlaid from "@/data/templates/winter-plaid.json";
import snowGlobeNight from "@/data/templates/snow-globe-night.json";
import gingerbreadCafe from "@/data/templates/gingerbread-cafe.json";
import mistletoeSage from "@/data/templates/mistletoe-sage.json";
import coquetteChristmas from "@/data/templates/coquette-christmas.json";
import parolNight from "@/data/templates/parol-night.json";
import newYearGlitter from "@/data/templates/new-year-glitter.json";
import harvestGold from "@/data/templates/harvest-gold.json";
import autumnPlaid from "@/data/templates/autumn-plaid.json";
import thankfulTable from "@/data/templates/thankful-table.json";
import cozyCider from "@/data/templates/cozy-cider.json";
import frutigerAqua from "@/data/templates/frutiger-aqua.json";
import purikuraPop from "@/data/templates/purikura-pop.json";
import matchaLatte from "@/data/templates/matcha-latte.json";
import grungeXerox from "@/data/templates/grunge-xerox.json";
import sunsetRoll from "@/data/templates/sunset-roll.json";
import cottageDaisy from "@/data/templates/cottage-daisy.json";
import darkAcademia from "@/data/templates/dark-academia.json";
import balletSatin from "@/data/templates/ballet-satin.json";
import sodaFountain from "@/data/templates/soda-fountain.json";
import y2kDisco from "@/data/templates/y2k-disco.json";
// v5 occasion packs: Valentine, Lunar New Year, Halloween
import valentineHearts from "@/data/templates/valentine-hearts.json";
import loveLetterMail from "@/data/templates/love-letter-mail.json";
import sweetheartGingham from "@/data/templates/sweetheart-gingham.json";
import cupidCloud from "@/data/templates/cupid-cloud.json";
import lanternGlow from "@/data/templates/lantern-glow.json";
import fortuneGold from "@/data/templates/fortune-gold.json";
import plumBlossom from "@/data/templates/plum-blossom.json";
import jadeEnvelope from "@/data/templates/jade-envelope.json";
import spookyNight from "@/data/templates/spooky-night.json";
import ghostGiggles from "@/data/templates/ghost-giggles.json";
import candyHaul from "@/data/templates/candy-haul.json";
import midnightBats from "@/data/templates/midnight-bats.json";

export const TEMPLATE_INDEX = indexData as unknown as TemplateIndex;

const RAW_TEMPLATES: TemplateFile[] = [
  milkCloud,
  cherryBlossom,
  seoulMono,
  pinkPicnic,
  bluePicnic,
  ribbonFrill,
  lavenderDay,
  butterDots,
  mintDots,
  plainCream,
  y2kChrome,
  cafeDay,
  navyRoll,
  graphite,
  forestPlaid,
  denimDays,
  pitStop,
  sandNotes,
  midnightStars,
  retroArcade,
  // New looks from the v2 mockup pack
  polaroid,
  cinematic,
  galleryFrame,
  filmRoll,
  contactSheet,
  postcard,
  scrapbook,
  polaroidGrid,
  bigTitleGrid,
  pastelRoundedSix,
  // v3 trend pack
  bowCoquette,
  laceLetter,
  gummyBerry,
  lightLeak,
  disposableDate,
  vampRose,
  poetPaper,
  neoDeco,
  operaRose,
  glacierBlue,
  moonDust,
  butterflyGarden,
  circusStripe,
  throwbackToy,
  penPals,
  // v4 pack
  candyCaneBooth,
  winterPlaid,
  snowGlobeNight,
  gingerbreadCafe,
  mistletoeSage,
  coquetteChristmas,
  parolNight,
  newYearGlitter,
  harvestGold,
  autumnPlaid,
  thankfulTable,
  cozyCider,
  frutigerAqua,
  purikuraPop,
  matchaLatte,
  grungeXerox,
  sunsetRoll,
  cottageDaisy,
  darkAcademia,
  balletSatin,
  sodaFountain,
  y2kDisco,
  // v5 occasion packs
  valentineHearts,
  loveLetterMail,
  sweetheartGingham,
  cupidCloud,
  lanternGlow,
  fortuneGold,
  plumBlossom,
  jadeEnvelope,
  spookyNight,
  ghostGiggles,
  candyHaul,
  midnightBats,
] as unknown as TemplateFile[];

// --- Validator ------------------------------------------------------------
// Small hand-written validator (no zod, per Phase 2). It rejects templates
// that would crash the renderer or escape the schema.

export class TemplateValidationError extends Error {
  constructor(
    public readonly templateId: string,
    public readonly reasons: string[]
  ) {
    super(`Template "${templateId}" failed validation: ${reasons.join("; ")}`);
    this.name = "TemplateValidationError";
  }
}

// ---- Families ------------------------------------------------------------
// The six style families of the redesign brief, in the order the rolls hang.

export interface FamilyDef {
  id: Family;
  label: string;
  // A few words on the look, shown with the family label on the rolls.
  blurb: string;
  // The grade the renderer gives the photos of this family (R6).
  photoGrade: PhotoGrade;
}

export const FAMILIES: FamilyDef[] = [
  { id: "sky", label: "Sky", blurb: "mist and blue", photoGrade: "cool" },
  { id: "soft", label: "Soft", blurb: "blush, rounded corners", photoGrade: "soft" },
  { id: "film", label: "Film", blurb: "ink and mono type", photoGrade: "cool" },
  { id: "gallery", label: "Gallery", blurb: "paper, wide margins", photoGrade: "clean" },
  { id: "fresh", label: "Fresh", blurb: "mint and tomato", photoGrade: "clean" },
  { id: "scrapbook", label: "Scrapbook", blurb: "tape and stickers", photoGrade: "warm-film" },
  { id: "holiday", label: "Holiday", blurb: "snow, plaid and harvest", photoGrade: "warm-film" },
];

export const FAMILY_MAP: Record<Family, FamilyDef> = Object.fromEntries(
  FAMILIES.map((f) => [f.id, f])
) as Record<Family, FamilyDef>;

/** A template's family. A template saved without one hangs with Scrapbook. */
export function familyOf(template: TemplateFile): Family {
  return template.family ?? "scrapbook";
}

/** Templates grouped by family, in FAMILIES order. An empty family is left out. */
export function templatesByFamily(): Array<{ family: FamilyDef; templates: TemplateFile[] }> {
  return FAMILIES.map((family) => ({
    family,
    templates: TEMPLATES.filter((t) => familyOf(t) === family.id),
  })).filter((group) => group.templates.length > 0);
}

/** A template's photo grade: its own, else its family's. */
export function photoGradeOf(template: TemplateFile): PhotoGrade {
  return template.photoGrade ?? FAMILY_MAP[familyOf(template)].photoGrade;
}

const VALID_AUDIENCES: Audience[] = ["soft", "men", "unisex"];
const VALID_CATEGORIES: Category[] = [
  "Cute",
  "Film",
  "Picnic",
  "Frills",
  "Minimal",
  "Y2K",
  "Holiday",
];
const VALID_FAMILIES: Family[] = FAMILIES.map((f) => f.id);
const VALID_GRADES: PhotoGrade[] = ["soft", "warm-film", "clean", "cool"];
const VALID_OVERLAYS = [
  "pattern",
  "linear-gradient",
  "radial-gradient",
  "solid",
];
const VALID_PATTERN_IDS = [
  "polka-dots",
  "gingham",
  "checker",
  "stripes",
  "denim-lines",
  "plaid",
  "neon-grid",
  "tiny-dots",
  "stars-night",
  "paper-grain",
  "snowfall",
  "candy-stripe",
  "falling-leaves",
];

function isHex(s: unknown): s is string {
  return typeof s === "string" && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s);
}

function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function pushIf(cond: boolean, reasons: string[], msg: string) {
  if (cond) reasons.push(msg);
}

function validateOverlay(o: Overlay, idx: number, reasons: string[]) {
  if (!VALID_OVERLAYS.includes(o.type)) {
    reasons.push(`overlay[${idx}].type "${o.type}" is not recognized`);
  }
  if (o.type === "pattern") {
    if (!o.pattern || !VALID_PATTERN_IDS.includes(o.pattern)) {
      reasons.push(`overlay[${idx}] pattern "${o.pattern}" not in catalog`);
    }
    pushIf(!isHex(o.color), reasons, `overlay[${idx}].color must be hex`);
  }
  if (o.type === "linear-gradient" || o.type === "radial-gradient") {
    if (o.type === "radial-gradient" && Array.isArray(o.at)) {
      // Asset-pack radial gradient: { at: [x,y], color, radius } — fades
      // from color to transparent. No stops required.
      pushIf(!Array.isArray(o.at) || o.at.length !== 2, reasons, `overlay[${idx}] radial-gradient.at must be [x,y]`);
      pushIf(!isHex(o.color), reasons, `overlay[${idx}].color must be hex`);
      pushIf(o.radius !== undefined && (o.radius < 0 || o.radius > 1), reasons, `overlay[${idx}].radius must be 0..1`);
    } else if (!Array.isArray(o.stops) || o.stops.length < 2) {
      reasons.push(`overlay[${idx}] gradient needs >=2 stops`);
    } else {
      o.stops.forEach((s, i) => {
        pushIf(!isHex(s[0]), reasons, `overlay[${idx}].stops[${i}][0] must be hex`);
        pushIf(!isNum(s[1]) || s[1] < 0 || s[1] > 1, reasons, `overlay[${idx}].stops[${i}][1] must be 0..1`);
      });
    }
  }
  if (o.scale !== undefined) pushIf(o.scale <= 0, reasons, `overlay[${idx}].scale must be > 0`);
  if (o.opacity !== undefined) pushIf(o.opacity < 0 || o.opacity > 1, reasons, `overlay[${idx}].opacity must be 0..1`);
}

function validateElement(el: AnyElement, idx: number, reasons: string[]) {
  if (!el.id) reasons.push(`element[${idx}].id missing`);
  pushIf(typeof el.visible !== "boolean" && el.visible !== undefined, reasons, `element[${idx}].visible must be boolean`);
  pushIf(typeof el.locked !== "boolean" && el.locked !== undefined, reasons, `element[${idx}].locked must be boolean`);
  if (el.opacity !== undefined) pushIf(el.opacity < 0 || el.opacity > 1, reasons, `element[${idx}].opacity must be 0..1`);

  if (el.type === "sticker") {
    pushIf(typeof el.asset !== "string" || !el.asset.startsWith("stickers/"), reasons, `element[${idx}] sticker.asset must be stickers/...`);
  }
  if (el.type === "frill") {
    pushIf(typeof (el as any).asset !== "string", reasons, `element[${idx}] frill.asset missing`);
    pushIf(!["sides", "top", "bottom", "frame"].includes((el as any).edge), reasons, `element[${idx}] frill.edge invalid`);
  }
  if (el.type === "text") {
    pushIf(typeof (el as any).text !== "string", reasons, `element[${idx}] text.text missing`);
  }
}

export function validateTemplate(t: unknown): TemplateFile {
  const reasons: string[] = [];
  const tmpl = t as TemplateFile;
  pushIf(!tmpl || typeof tmpl !== "object", reasons, "template must be an object");
  if (reasons.length) throw new TemplateValidationError("(unknown)", reasons);

  pushIf(tmpl.schemaVersion !== 1, reasons, `schemaVersion must be 1, got ${tmpl.schemaVersion}`);
  pushIf(typeof tmpl.id !== "string", reasons, "id must be string");
  pushIf(typeof tmpl.name !== "string", reasons, "name must be string");
  pushIf(!VALID_AUDIENCES.includes(tmpl.audience), reasons, `audience "${tmpl.audience}" invalid`);
  pushIf(!VALID_CATEGORIES.includes(tmpl.category), reasons, `category "${tmpl.category}" invalid`);
  pushIf(
    tmpl.family !== undefined && !VALID_FAMILIES.includes(tmpl.family),
    reasons,
    `family "${tmpl.family}" invalid`
  );
  pushIf(tmpl.isNew !== undefined && typeof tmpl.isNew !== "boolean", reasons, "isNew must be boolean");
  pushIf(
    tmpl.photoGrade !== undefined && !VALID_GRADES.includes(tmpl.photoGrade),
    reasons,
    `photoGrade "${tmpl.photoGrade}" invalid`
  );
  pushIf(!Array.isArray(tmpl.tags), reasons, "tags must be array");

  if (tmpl.background) {
    pushIf(!isHex(tmpl.background.base), reasons, "background.base must be hex");
    (tmpl.background.overlays || []).forEach((o, i) => validateOverlay(o, i, reasons));
  } else {
    reasons.push("background missing");
  }

  if (tmpl.photoFrame) {
    const f: PhotoFrame = tmpl.photoFrame;
    pushIf(!isHex(f.borderColor), reasons, "photoFrame.borderColor must be hex");
    pushIf(!isNum(f.borderWidth) || f.borderWidth < 0, reasons, "photoFrame.borderWidth must be >= 0");
    pushIf(!isNum(f.cornerRadius) || f.cornerRadius < 0, reasons, "photoFrame.cornerRadius must be >= 0");
  } else {
    reasons.push("photoFrame missing");
  }

  pushIf(!Array.isArray(tmpl.elements), reasons, "elements must be array");
  if (Array.isArray(tmpl.elements)) {
    tmpl.elements.forEach((el, i) => validateElement(el, i, reasons));
  }

  if (reasons.length) throw new TemplateValidationError(tmpl.id || "(unknown)", reasons);
  return tmpl;
}

// All 30 templates are validated once at module load.
const VALIDATED: TemplateFile[] = RAW_TEMPLATES.map(validateTemplate);

export const TEMPLATES: TemplateFile[] = VALIDATED;

export const TEMPLATE_MAP: Record<string, TemplateFile> = Object.fromEntries(
  VALIDATED.map((t) => [t.id, t])
);

export function getTemplate(id: string): TemplateFile {
  const t = TEMPLATE_MAP[id];
  if (!t) throw new Error(`Unknown template: ${id}`);
  return t;
}

// Dev-only: the catalog on window, so the render checks can drive every
// template through the real renderer.
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  (window as any).__sundayTemplates = TEMPLATES;
}

export function filterTemplates(filter: TemplateFilter): TemplateFile[] {
  if (filter === "all") return TEMPLATES;
  if (filter === "men") return TEMPLATES.filter((t) => t.audience === "men");
  if (filter === "soft") return TEMPLATES.filter((t) => t.audience === "soft");
  if (filter === "cute") return TEMPLATES.filter((t) => t.category === "Cute");
  if (filter === "film") return TEMPLATES.filter((t) => t.category === "Film");
  if (filter === "frills") return TEMPLATES.filter((t) => t.category === "Frills");
  if (filter === "picnic") return TEMPLATES.filter((t) => t.category === "Picnic");
  if (filter === "y2k") return TEMPLATES.filter((t) => t.category === "Y2K");
  if (filter === "minimal") return TEMPLATES.filter((t) => t.category === "Minimal");
  return TEMPLATES;
}

export type TemplateFilter =
  | "all"
  | "soft"
  | "cute"
  | "men"
  | "film"
  | "frills"
  | "picnic"
  | "y2k"
  | "minimal";

export const FILTER_CHIPS: Array<{ id: TemplateFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "soft", label: "Soft & cute" },
  { id: "men", label: "Men" },
  { id: "film", label: "Film & mono" },
  { id: "frills", label: "Frills" },
  { id: "picnic", label: "Picnic" },
  { id: "y2k", label: "Y2K" },
];
