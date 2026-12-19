import { FeatureHighlights } from "@/components/brand/feature-highlights";
import { Wordmark } from "@/components/brand/wordmark";
import { cn } from "@/lib/utils";

/**
 * Branded frame for pages outside the app shells (sign-in, sign-up, the
 * no-firm welcome page): the content sits beside the dark product panel on
 * wide screens and under the wordmark on phones.
 */
export function BrandFrame({
  children,
  wide = false,
}: {
  children: React.ReactNode;
  /** A wider content column, for a card with more than a sign-in form. */
  wide?: boolean;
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
      <main className="flex flex-col items-center justify-center bg-white px-4 py-10">
        <div className="mb-8 lg:hidden">
          <Wordmark />
        </div>
        <div className={cn("flex w-full justify-center", wide ? "max-w-lg" : "max-w-[26rem]")}>{children}</div>
        <p className="mt-8 text-center text-sm text-gray-600 lg:hidden">
          The operations platform for college counseling firms
        </p>
      </main>
    </div>
  );
}
