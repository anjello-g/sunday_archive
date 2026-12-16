import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UiKitGallery } from "./UiKitGallery";

// Storybook-style page for the UI kit. Development only: it is not linked
// anywhere, never indexed, and not precached by the service worker. In a
// production build the route is a 404 (plan: gate /dev/ui).
export const metadata: Metadata = {
  title: "UI kit — Sunday Archive",
  robots: { index: false, follow: false },
};

export default function DevUiPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <UiKitGallery />;
}
