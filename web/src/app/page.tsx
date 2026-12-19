import { FeatureHighlights } from "@/components/brand/feature-highlights";
import { Wordmark } from "@/components/brand/wordmark";
import { LinkButton } from "@/components/ui/link-button";

/**
 * Public landing page, in the same colors as the app's own pages: white,
 * ink headings, a line under the header, and each feature area as a tile
 * in its area color. The feature list is shared with the sign-in frame.
 */
export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-gray-200">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4">
          <Wordmark />
          <LinkButton href="/sign-in" variant="outline" size="sm">
            Sign In
          </LinkButton>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-12 sm:py-16">
        <div className="max-w-3xl">
          <p className="eyebrow text-primary-700">For college counseling firms</p>
          <h1 className="mt-2 text-4xl font-bold leading-tight sm:text-5xl">
            Every student&apos;s path to college, in one place.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-gray-600">
            CounselWorks runs a college counseling firm end to end, for
            counselors, students and parents.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <LinkButton href="/sign-up" size="lg" trailingIcon="next">
              Get Started
            </LinkButton>
          </div>
        </div>
        <FeatureHighlights tone="light" className="mt-12 sm:grid-cols-2 lg:grid-cols-3" />
      </main>
      <footer className="border-t border-gray-200">
        <p className="mx-auto w-full max-w-6xl px-6 py-5 text-sm text-gray-600">
          The operations platform for college counseling firms
        </p>
      </footer>
    </div>
  );
}
