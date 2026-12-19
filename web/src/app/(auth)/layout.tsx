import { Wordmark } from "@/components/brand/wordmark";
import { FeatureHighlights } from "@/components/brand/feature-highlights";

/**
 * Branded auth frame: the Clerk widget sits beside a product panel on wide
 * screens and under the wordmark on phones. The widget's own colors and
 * type come from components/brand/clerk-appearance.ts.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="auth-panel hidden flex-col justify-between gap-10 p-12 lg:flex">
        <Wordmark dark />
        <div>
          <p className="font-display text-4xl font-bold leading-tight text-white">
            Every student&apos;s path to college, in one place.
          </p>
          <p className="mt-4 max-w-xl text-base text-primary-100">
            CounselWorks runs a college counseling firm end to end, for
            counselors, students and parents.
          </p>
          <FeatureHighlights className="mt-10 xl:grid-cols-2" />
        </div>
        <p className="text-sm text-primary-100">
          The operations platform for college counseling firms
        </p>
      </aside>
      <main className="flex flex-col items-center justify-center bg-canvas px-4 py-10">
        <div className="mb-8 lg:hidden">
          <Wordmark />
        </div>
        <div className="flex w-full max-w-[26rem] justify-center">{children}</div>
        <p className="mt-8 text-center text-sm text-gray-600 lg:hidden">
          The operations platform for college counseling firms
        </p>
      </main>
    </div>
  );
}
