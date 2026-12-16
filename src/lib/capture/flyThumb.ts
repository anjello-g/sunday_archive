// Fly a thumbnail from one element to another — the shot "drops" into its
// slot when captured (Capture) or placed (Pick). Pure DOM + Web Animations,
// so both screens share it. Honours prefers-reduced-motion by not flying.

export function flyThumb(
  from: HTMLElement | null,
  to: HTMLElement | null,
  src: string,
  ms = 460
): Promise<void> {
  if (typeof window === "undefined" || !from || !to || !src) return Promise.resolve();
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  if (!a.width || !b.width) return Promise.resolve();

  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  img.setAttribute("aria-hidden", "true");
  img.style.cssText = [
    "position:fixed",
    `left:${a.left + a.width / 2}px`,
    `top:${a.top + a.height / 2}px`,
    `width:${Math.min(a.width, 160)}px`,
    `height:${Math.min(a.width, 160) * (a.height / a.width)}px`,
    "object-fit:cover",
    "border-radius:12px",
    "border:2px solid #1B1A17",
    "box-shadow:0 10px 24px rgba(27,26,23,0.35)",
    "z-index:60",
    "pointer-events:none",
    "transform:translate(-50%,-50%)",
  ].join(";");
  document.body.appendChild(img);

  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const spin = Math.random() < 0.5 ? -8 : 8;
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      img.remove();
      resolve();
    };
    const anim = img.animate(
      [
        { transform: "translate(-50%, -50%) rotate(0deg) scale(1)" },
        {
          transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${spin}deg) scale(${Math.max(0.12, Math.min(1, b.width / Math.min(a.width, 160)))})`,
        },
      ],
      { duration: ms, easing: "cubic-bezier(0.3, 0.7, 0.2, 1)", fill: "forwards" }
    );
    anim.onfinish = finish;
    anim.oncancel = finish;
    // Safety net in case the animation events never fire.
    setTimeout(finish, ms + 200);
  });
}
