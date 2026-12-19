// Sunday Archive — one footer line on every style (fix plan item 3).
//
// Every strip is drawn by renderStrip, which first merges the template's
// elements with the person's edits. This module decides, for one template,
// which text line is "the footer caption" — the footer line with the largest
// font that is not just a date — and what the strip-text setting would do to
// it. Header lines (a line centred above the first photo row of the
// template's own layout) are never touched, an edit made in Studio always
// wins, and only the text changes: font, size, colour and place stay.

import { getLayoutEntry } from "@/lib/layouts";
import { expandDateTokens } from "@/lib/rendering/assets";
import { getPref } from "@/lib/storage/prefs";
import type { AnyElement, TemplateFile, TextElement } from "@/types";

/** The caption field's length limit, so a line never has to shrink to a
 *  footnote to fit its band. */
export const FOOTER_TEXT_MAX = 32;

export interface FooterTextSettings {
  on: boolean;
  text: string;
  keepDate: boolean;
}

/** The strip-text setting as it stands right now. */
export function footerSettingsFromPrefs(): FooterTextSettings {
  return {
    on: getPref("footerTextOn", false),
    text: getPref("footerText", ""),
    keepDate: getPref("footerKeepDate", true),
  };
}

/** A line that is nothing but date tokens and separators: the style's date
 *  line, not its caption. */
export function isDateOnlyLine(text: string): boolean {
  const stripped = text.replace(/\{\{date[^}]*\}\}/g, "");
  // Separators a style might set around the date.
  return stripped.replace(/[\s·|/\\\-—–,.:;()]+/g, "").length === 0;
}

/** What the settings would change in one template: which line carries the
 *  caption, and which date lines are hidden. Null when there is nothing to
 *  do (the setting is off, the text is empty, or the person edited every
 *  footer line). */
interface FooterPlan {
  captionId: string | null;
  captionText: string;
  hideDateIds: string[];
}

function planFooter(
  template: TemplateFile,
  editedIds: Set<string>,
  settings: FooterTextSettings
): FooterPlan | null {
  if (!settings.on) return null;
  const text = settings.text.trim().slice(0, FOOTER_TEXT_MAX);
  if (!text) return null;
  const ownLayout = getLayoutEntry(template.layout.id, template.layout.shape);
  // The same header/footer split planTextLayout makes: a line centred above
  // the first photo row of the template's own layout is a header line.
  const firstPhotoTop = ownLayout.slots[0]?.y ?? 0;
  const candidates: TextElement[] = [];
  const dateIds: string[] = [];
  for (const el of template.elements) {
    if (el.type !== "text" || editedIds.has(el.id) || el.visible === false) continue;
    if (!expandDateTokens(el.text || "").trim()) continue;
    const centre = (el.y ?? 0) + (el.height ?? 240) / 2;
    if (centre < firstPhotoTop) continue; // header: never touched
    if (isDateOnlyLine(el.text || "")) dateIds.push(el.id);
    else candidates.push(el);
  }
  // The main caption: the largest footer line that is not just a date.
  const caption = [...candidates].sort((a, b) => (b.fontSize ?? 60) - (a.fontSize ?? 60))[0] ?? null;
  return {
    captionId: caption?.id ?? null,
    captionText: text,
    hideDateIds: settings.keepDate ? [] : dateIds,
  };
}

/**
 * Apply the strip-text setting to a merged element set. Only the caption
 * line's TEXT changes (font, size, colour and place are the template's own);
 * date lines are hidden when "Keep the date" is off. Lines the person edited
 * (their ids in `editedIds`) are left alone — an edit in Studio always wins.
 * Returns the same array when nothing changes.
 */
export function applyFooterText(
  elements: AnyElement[],
  template: TemplateFile,
  settings: FooterTextSettings,
  editedIds?: Set<string>
): AnyElement[] {
  const plan = planFooter(template, editedIds ?? new Set(), settings);
  if (!plan || (!plan.captionId && plan.hideDateIds.length === 0)) return elements;
  let changed = false;
  const out = elements.map((el) => {
    if (el.type !== "text") return el;
    if (plan.captionId !== null && el.id === plan.captionId) {
      changed = true;
      return { ...el, text: plan.captionText };
    }
    if (plan.hideDateIds.includes(el.id)) {
      changed = true;
      return { ...el, visible: false };
    }
    return el;
  });
  return changed ? out : elements;
}

/**
 * The caption choice as ordinary edits (fix plan item 3, "freeze on save"):
 * full element copies that autosave stores in the saved elementOverrides, so
 * a strip on the wall keeps the words it was made with even after the
 * setting changes. An already-edited line is not frozen — the person's edit
 * is already permanent.
 */
export function footerEditsForSave(
  template: TemplateFile,
  overrides: AnyElement[],
  settings: FooterTextSettings
): AnyElement[] {
  const plan = planFooter(template, new Set(overrides.map((o) => o.id)), settings);
  if (!plan) return [];
  const edits: AnyElement[] = [];
  for (const el of template.elements) {
    if (el.type !== "text") continue;
    if (el.id === plan.captionId) edits.push({ ...el, text: plan.captionText });
    else if (plan.hideDateIds.includes(el.id)) edits.push({ ...el, visible: false });
  }
  return edits;
}

// Dev-only: the pure function on window, so the footer check can drive every
// template through the real code.
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  (window as any).__applyFooterText = applyFooterText;
  (window as any).__footerEditsForSave = footerEditsForSave;
}
