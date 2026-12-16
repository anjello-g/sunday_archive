"use client";

import { forwardRef } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "ink";

// Written out in full on purpose: Tailwind only keeps a component-layer rule whose
// class name appears literally in the source, so these are never built from props.
const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "btn btn-primary",
  secondary: "btn btn-secondary",
  ghost: "btn btn-ghost",
  ink: "btn btn-ink",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * primary   56 px sun pill, ink text — the one yellow action on a screen.
   * secondary 48 px paper pill, sticker shadow in blue.
   * ghost     quiet text button.
   * ink       dark pill for ink surfaces (Studio dock, print counter).
   */
  variant?: ButtonVariant;
  children: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", className = "", children, type = "button", ...rest }, ref) => {
    return (
      <button ref={ref} type={type} className={`${VARIANT_CLASS[variant]} ${className}`} {...rest}>
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";
