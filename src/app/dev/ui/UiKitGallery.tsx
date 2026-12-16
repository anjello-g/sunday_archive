"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Camera,
  Check,
  FolderOpen,
  Heart,
  Image as ImageIcon,
  Layers,
  MoreHorizontal,
  RotateCcw,
  Settings,
  Sparkles,
  StickyNote,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, type TapeColour } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { IconButton } from "@/components/ui/IconButton";
import { IconMenu } from "@/components/ui/IconMenu";
import { OptionTile } from "@/components/ui/OptionTile";
import { Switch } from "@/components/ui/Switch";
import { TopBar } from "@/components/ui/TopBar";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { PALETTE, contrastRatio } from "@/lib/color";

function Section({
  title,
  note,
  children,
  className = "",
  tape = false,
}: {
  title: string;
  note?: string;
  children: ReactNode;
  className?: string;
  tape?: TapeColour | false;
}) {
  return (
    <Card tape={tape} className={`span-6 p-6 ${className}`}>
      <div className="t-stamp mb-1 text-blue">{title}</div>
      <h2 className="t-h2 mb-2">{title}</h2>
      {note && <p className="t-body mb-4 max-w-[52ch] text-ink-soft">{note}</p>}
      {children}
    </Card>
  );
}

function Swatch({ name, hex, text }: { name: string; hex: string; text: string }) {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden
        className="grid h-12 w-12 shrink-0 place-items-center rounded-card border border-ink/20 font-display text-[24px] font-extrabold"
        style={{ background: hex, color: text }}
      >
        Aa
      </span>
      <div className="min-w-0">
        <div className="t-label">{name}</div>
        <div className="t-stamp text-ink-soft">{hex}</div>
      </div>
    </div>
  );
}

const TEXT_PAIRS: Array<[string, string, string]> = [
  ["Ink on paper", PALETTE.ink, PALETTE.paper],
  ["Ink soft on paper", PALETTE.inkSoft, PALETTE.paper],
  ["Paper on blue", PALETTE.paper, PALETTE.blue],
  ["Ink on sun", PALETTE.ink, PALETTE.sun],
  ["Ink on blush", PALETTE.ink, PALETTE.blush],
  ["Ink on tomato", PALETTE.ink, PALETTE.tomato],
  ["Blue on paper", PALETTE.blue, PALETTE.paper],
  ["Blue on mist", PALETTE.blue, PALETTE.mist],
  ["Ink soft on paper deep", PALETTE.inkSoft, PALETTE.paperDeep],
];

function MotionDemo() {
  const [run, setRun] = useState(0);
  const replay = () => setRun((r) => r + 1);
  const stage = "relative h-28 overflow-hidden rounded-input bg-paper-deep";
  return (
    <div className="grid grid-cols-2 gap-4">
      <div className={stage} aria-label="Print-out">
        <div key={`p${run}`} className="anim-print-out absolute inset-x-6 top-3 h-16 rounded-input bg-mist" />
      </div>
      <div className={stage} aria-label="Countdown numeral">
        <div key={`c${run}`} className="anim-count t-display-l absolute inset-0 grid place-items-center text-ink">
          3
        </div>
      </div>
      <div className={stage} aria-label="Sticker slap">
        <div
          key={`s${run}`}
          className="anim-slap absolute left-1/2 top-1/2 -ml-6 -mt-6 h-12 w-12 rounded-full bg-sun"
          style={{ ["--slap-rotation" as string]: "6deg" }}
        />
      </div>
      <div className={stage} aria-label="Wall drift">
        <div className="anim-drift absolute left-1/2 top-4 -ml-5 h-16 w-10 rounded-input bg-sun shadow-paper" />
      </div>
      <div className={stage} aria-label="Shutter flash">
        <button
          type="button"
          aria-label="Play the 120 ms shutter flash"
          className="anim-fade-in absolute inset-0 bg-mist"
          onClick={(e) => {
            const el = e.currentTarget;
            el.classList.remove("anim-flash");
            void el.offsetWidth;
            el.classList.add("anim-flash");
          }}
        />
      </div>
      <div className="flex items-center justify-center">
        <Button variant="secondary" onClick={replay}>
          <RotateCcw size={20} strokeWidth={1.75} aria-hidden /> Replay
        </Button>
      </div>
    </div>
  );
}

export function UiKitGallery() {
  const [chip, setChip] = useState("Film");
  const [tile, setTile] = useState("2x2");
  const [mirror, setMirror] = useState(true);
  const [countdown, setCountdown] = useState(true);
  const [sheet, setSheet] = useState(false);

  return (
    <main className="screen paper-grain pb-24">
      <div className="px-8 pt-8">
        <div className="t-stamp text-blue">hidden page · not linked · noindex</div>
        <h1 className="t-display-xl text-ink">UI kit</h1>
        <p className="t-body mt-2 max-w-[60ch] text-ink-soft">
          Every component in every state, on the tokens from the redesign brief.{" "}
          <code className="font-mono text-[14px] text-ink">/dev/ui</code>
        </p>
      </div>

      <div className="sa-grid mt-8">
        <Section title="Type" note="Four families. Max three on a screen, two on a strip. Caps only for mono labels." className="span-6">
          <div className="space-y-4">
            <div>
              <div className="t-stamp text-ink-soft">Display XL · clamp(88px, 17vw, 240px) / 0.84 · Fraunces 800</div>
              <div className="no-scrollbar overflow-x-auto">
                <div className="t-display-xl w-max">SUNDAY</div>
              </div>
            </div>
            <div>
              <div className="t-stamp text-ink-soft">Display L · clamp(48px, 8vw, 104px) / 0.95 · Fraunces 800</div>
              <div className="no-scrollbar overflow-x-auto">
                <div className="t-display-l w-max">Archive</div>
              </div>
            </div>
            <div>
              <div className="t-stamp text-ink-soft">H2 · 32 / 1.1 · Fraunces 700</div>
              <div className="t-h2">Pick your four</div>
            </div>
            <div>
              <div className="t-stamp text-ink-soft">Body · 17 / 1.5 · Instrument Sans 400</div>
              <p className="t-body">
                Four cuts, one little memory. The strips are the heroes; the interface is the booth around them.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <div className="t-stamp text-ink-soft">Label · 13 / 1.2 · 600</div>
                <div className="t-label">Looks good</div>
              </div>
              <div>
                <div className="t-stamp text-ink-soft">Stamp · 12 min · DM Mono · 0.12em caps</div>
                <div className="t-stamp">12.14.2026 · frame 02</div>
              </div>
              <div>
                <div className="t-stamp text-ink-soft">Hand accent · Gaegu (never body text)</div>
                <div className="t-hand text-[28px] text-ink">worth keeping</div>
              </div>
            </div>
          </div>
        </Section>

        <Section title="Colour" note="Computed with the WCAG formula from src/lib/color.ts. Body text needs 4.5:1." className="span-6">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3">
            <Swatch name="Cloud paper" hex={PALETTE.paper} text={PALETTE.ink} />
            <Swatch name="Paper deep" hex={PALETTE.paperDeep} text={PALETTE.ink} />
            <Swatch name="Ink" hex={PALETTE.ink} text={PALETTE.paper} />
            <Swatch name="Ink soft" hex={PALETTE.inkSoft} text={PALETTE.paper} />
            <Swatch name="Booth blue" hex={PALETTE.blue} text={PALETTE.paper} />
            <Swatch name="Blue mist" hex={PALETTE.mist} text={PALETTE.ink} />
            <Swatch name="Sun" hex={PALETTE.sun} text={PALETTE.ink} />
            <Swatch name="Blush" hex={PALETTE.blush} text={PALETTE.ink} />
            <Swatch name="Tomato" hex={PALETTE.tomato} text={PALETTE.ink} />
            <Swatch name="Mint" hex={PALETTE.mint} text={PALETTE.ink} />
          </div>
          <table className="mt-5 w-full border-collapse text-left">
            <caption className="t-stamp pb-2 text-left text-ink-soft">Text pairs used by the interface</caption>
            <thead>
              <tr className="t-stamp text-ink-soft">
                <th scope="col" className="pb-1 font-medium">Pair</th>
                <th scope="col" className="pb-1 font-medium">Ratio</th>
                <th scope="col" className="pb-1 font-medium">4.5:1</th>
              </tr>
            </thead>
            <tbody className="t-body">
              {TEXT_PAIRS.map(([name, fg, bg]) => {
                const ratio = contrastRatio(fg, bg);
                return (
                  <tr key={name}>
                    <th scope="row" className="font-normal">
                      <span
                        aria-hidden
                        className="mr-2 inline-block h-5 w-5 rounded-full border border-ink/20 align-middle"
                        style={{ background: bg, color: fg }}
                      />
                      {name}
                    </th>
                    <td>{ratio.toFixed(1)} : 1</td>
                    <td className="text-ink">
                      <span
                        aria-hidden
                        className="mr-2 inline-block h-3 w-3 rounded-full border border-ink/20 align-middle"
                        style={{ background: ratio >= 4.5 ? PALETTE.mint : PALETTE.tomato }}
                      />
                      {ratio >= 4.5 ? "passes" : "fails"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Section>

        <Section title="Buttons" tape="sun" note="Sticker look: 2 px ink border, 3 px 3 px 0 ink shadow. Press: translate 2 px, shadow shrinks, 120 ms. One primary per screen.">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex flex-col items-center gap-2">
              <Button onClick={() => {}}>Start the booth</Button>
              <span className="t-stamp text-ink-soft">primary · 56 px</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <Button variant="secondary" onClick={() => {}}>Save</Button>
              <span className="t-stamp text-ink-soft">secondary · 48 px</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <Button variant="ghost" onClick={() => {}}>Skip</Button>
              <span className="t-stamp text-ink-soft">ghost · 44 px</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <Button variant="ink" onClick={() => {}}>Print counter</Button>
              <span className="t-stamp text-ink-soft">ink · btn-ink</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <Button disabled onClick={() => {}}>Looks good</Button>
              <span className="t-stamp text-ink-soft">primary disabled</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <Button onClick={() => {}}>
                <Camera size={24} strokeWidth={1.75} aria-hidden /> With icon
              </Button>
              <span className="t-stamp text-ink-soft">icon 24 / 1.75</span>
            </div>
          </div>
          <p className="t-label mt-4 text-ink-soft">
            Tab to any control to see the blue 2 px focus ring. Focus offset is 4 px so the ring clears the sticker shadow.
          </p>
        </Section>

        <Section title="Icon buttons" note="44 x 44 round. Paper variant reads on the blue curtain; ink variant is the Studio dock.">
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-wrap items-center gap-4 rounded-input bg-paper p-4">
              <IconButton icon={Settings} label="Settings" />
              <IconButton icon={Settings} label="Settings" variant="paper" />
              <IconButton icon={Settings} label="Settings" disabled />
              <span className="t-stamp ml-auto text-ink-soft">default · paper · disabled</span>
            </div>
            <div className="booth-wall on-blue flex flex-wrap items-center gap-4 rounded-input p-4">
              <IconButton icon={FolderOpen} label="Strip Wall" variant="paper" />
              <IconButton icon={Settings} label="Settings" variant="paper" />
              <span className="t-stamp ml-auto text-paper">paper, on blue</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 rounded-pill bg-ink p-2">
              <IconButton icon={Sparkles} label="Stickers" variant="ink" selected />
              <IconButton icon={Layers} label="Layers" variant="ink" />
              <IconButton icon={Heart} label="Hidden tool" variant="ink" disabled />
              <span className="t-stamp ml-2 pl-2 text-paper">ink · selected = sun dot</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 rounded-input bg-paper-deep p-4">
              <IconButton icon={ArrowLeft} label="Back" />
              <IconButton icon={MoreHorizontal} label="More" />
              <span className="t-stamp ml-auto text-ink-soft">on a well</span>
            </div>
          </div>
        </Section>

        <Section title="Chips" note="Die-cut: 36 px tall, 2 px ink border. Selected = blue fill with paper text. Hit area 44 px.">
          <div className="flex flex-wrap items-center gap-3">
            {["Sky", "Soft", "Film", "Gallery", "Fresh"].map((name) => (
              <Chip key={name} active={chip === name} onClick={() => setChip(name)}>
                {name}
              </Chip>
            ))}
            <Chip disabled onClick={() => {}}>
              Disabled
            </Chip>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Chip active onClick={() => {}}>
              <Check size={16} strokeWidth={2} aria-hidden /> Selected
            </Chip>
            <span className="t-stamp text-ink-soft">chip with icon · 16 px</span>
          </div>
        </Section>

        <Section title="Cards, tiles, fields" note="Paper with grain, radius 20, 1 px ink at 12 percent. Optional tape top centre.">
          <div className="grid grid-cols-2 gap-x-6 gap-y-6">
            <div className="grid grid-cols-3 gap-4 rounded-input bg-paper-deep p-4">
              <Card className="p-4">
                <div className="t-label">Plain</div>
              </Card>
              <Card tape="blush" className="p-4">
                <div className="t-label">Tape blush</div>
              </Card>
              <Card tape="sun" className="p-4">
                <div className="t-label">Tape sun</div>
              </Card>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {["4x1", "2x2"].map((id) => (
                <OptionTile key={id} selected={tile === id} onClick={() => setTile(id)} ariaLabel={`Layout ${id}`}>
                  <span aria-hidden className="block h-6 w-5 border-2 border-current" />
                  {id}
                </OptionTile>
              ))}
              <OptionTile disabled onClick={() => {}}>
                <span aria-hidden className="block h-6 w-5 border-2 border-current" />
                1x1
              </OptionTile>
              <span className="t-stamp text-ink-soft">selected / idle / disabled</span>
            </div>
            <div className="flex flex-wrap items-center gap-8">
              <label className="flex items-center gap-3">
                <Switch on={mirror} onChange={setMirror} label="Mirror the camera" />
                <span className="t-label">Mirror</span>
              </label>
              <label className="flex items-center gap-3">
                <Switch on={countdown} onChange={setCountdown} label="Countdown" />
                <span className="t-label">Countdown</span>
              </label>
              <Switch on={true} onChange={() => {}} label="Disabled switch" disabled />
              <span className="t-stamp text-ink-soft">on / off / disabled</span>
            </div>
            <input className="field" placeholder="Rename this strip…" aria-label="Sample field" />
          </div>
        </Section>

        <Section title="Sheets and menus" note="Sheet radius 28. Menu is a paper card; both close with Escape and trap nothing else.">
          <div className="flex flex-wrap items-center gap-4">
            <Button variant="secondary" onClick={() => setSheet(true)}>
              Open bottom sheet
            </Button>
            <IconMenu
              items={[
                { label: "Duplicate", onSelect: () => {} },
                { label: "Rename", onSelect: () => {} },
                { label: "Delete", onSelect: () => {} },
              ]}
              variant="paper"
            />
            <span className="t-stamp text-ink-soft">IconMenu, paper variant</span>
          </div>
          <BottomSheet open={sheet} onClose={() => setSheet(false)} title="This strip" label="Project">
            <div className="flex flex-col gap-2">
              <Button variant="secondary" onClick={() => setSheet(false)}>
                <ImageIcon size={24} strokeWidth={1.75} aria-hidden /> Duplicate
              </Button>
              <Button variant="secondary" onClick={() => setSheet(false)}>
                <StickyNote size={24} strokeWidth={1.75} aria-hidden /> Rename
              </Button>
              <Button variant="ghost" onClick={() => setSheet(false)}>
                Delete
              </Button>
            </div>
          </BottomSheet>
          <div className="mt-4 flex flex-wrap items-center gap-6">
            <TopBar title="Archive" label="Step 2 of 3" backHref="/" right={<IconButton icon={Settings} label="Settings" />} className="w-auto flex-1 basis-full" />
            <TopBar title="Export" size="label" backHref="/" className="w-auto flex-1 basis-full" />
          </div>
        </Section>

        <Section title="Motion" note="Print-out 600 ms, countdown spring 900 ms, sticker slap 220 ms, wall drift 6 px on a 9 s loop, shutter flash 120 ms. All off with prefers-reduced-motion.">
          <MotionDemo />
        </Section>

        <Section title="Texture" note="Grain: feTurbulence tile at 4 percent, multiply, on cloud paper. Halftone dots at 8 percent on blue. Cloud edge closes the Home wall.">
          <div className="grid grid-cols-3 gap-4">
            <div className="paper-grain relative isolate flex h-28 items-end rounded-input bg-paper p-3">
              <span className="t-stamp text-ink-soft">grain</span>
            </div>
            <div className="flex h-28 items-end rounded-input bg-paper p-3">
              <span className="t-stamp text-ink-soft">no grain</span>
            </div>
            <div className="booth-wall flex h-28 items-end rounded-input p-3">
              <span className="t-stamp text-paper">booth wall</span>
            </div>
            <div className="relative col-span-3 h-28 overflow-hidden rounded-input bg-paper-deep">
              <div className="booth-wall absolute inset-x-0 top-0 h-20" />
              <div className="cloud-edge absolute inset-x-0 bottom-0" />
            </div>
          </div>
        </Section>
      </div>
    </main>
  );
}
