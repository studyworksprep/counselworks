import Link from "next/link";
import { FeatureHighlights } from "@/components/brand/feature-highlights";
import { Wordmark } from "@/components/brand/wordmark";

/**
 * Public landing page. Shares the dark brand panel and the feature list
 * with the sign-in frame ((auth)/layout.tsx) so the two read as one entry
 * to the product.
 */
export default function HomePage() {
  return (
    <div className="auth-panel flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center px-6 py-6">
        <Wordmark dark />
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-12">
        <div className="max-w-3xl">
          <h1 className="text-4xl font-bold leading-tight text-white sm:text-5xl">
            Every student&apos;s path to college, in one place.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-primary-100">
            CounselWorks runs a college counseling firm end to end, for
            counselors, students and parents.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/sign-in"
              className="rounded-lg bg-white px-6 py-3 font-semibold text-primary-700 shadow-sm transition-colors hover:bg-primary-50"
            >
              Sign In
            </Link>
            <Link
              href="/sign-up"
              className="rounded-lg px-6 py-3 font-semibold text-white ring-1 ring-inset ring-white/40 transition-colors hover:bg-white/10"
            >
              Get Started
            </Link>
          </div>
        </div>
        <FeatureHighlights className="mt-14 border-t border-white/15 pt-10 sm:grid-cols-2 lg:grid-cols-3" />
      </main>
      <footer className="mx-auto w-full max-w-6xl px-6 py-6 text-sm text-primary-100">
        The operations platform for college counseling firms
      </footer>
    </div>
  );
}
