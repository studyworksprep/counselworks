import { BrandFrame } from "@/components/brand/brand-frame";

/**
 * Sign-in and sign-up sit in the shared brand frame. The Clerk widget's own
 * colors and type come from components/brand/clerk-appearance.ts, which also
 * caps its width.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <BrandFrame>{children}</BrandFrame>;
}
