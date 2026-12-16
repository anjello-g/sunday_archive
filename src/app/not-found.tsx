import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen-d flex items-center justify-center px-6">
      <section className="text-center max-w-md">
        <h1 className="text-3xl font-semibold text-ink" style={{ fontFamily: "var(--font-display)" }}>
          Page not found.
        </h1>
        <p className="mt-3 text-sm text-ink-soft">
          The page you tried to open isn&rsquo;t part of Sunday Archive.
        </p>
        <Link href="/" className="btn-primary mt-6 inline-flex">
          Back to Home
        </Link>
      </section>
    </main>
  );
}
