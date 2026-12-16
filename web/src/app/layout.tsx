import type { Metadata } from "next";
import localFont from "next/font/local";
import { ClerkProvider } from "@clerk/nextjs";
import { ConfirmDialogProvider } from "@/components/ui/confirm-dialog";
import { ToastProvider } from "@/components/ui/toast";
import { clerkAppearance, clerkLocalization } from "@/components/brand/clerk-appearance";
import "./globals.css";

// Brand typefaces: Inter for text, Playfair Display for page and card
// titles (the pairing Studyworks.io uses). Both are the latin subsets of the
// variable fonts, committed in app/fonts/ under the SIL Open Font License,
// so a build never depends on fetching them.
const inter = localFont({
  src: "./fonts/inter-latin-variable.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-inter",
});
const playfair = localFont({
  src: "./fonts/playfair-display-latin-variable.woff2",
  weight: "400 900",
  display: "swap",
  variable: "--font-playfair",
});

export const metadata: Metadata = {
  title: "CounselWorks - College Counseling Platform",
  description:
    "Professional college counseling operations platform for managing students, applications, and workflows.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/dashboard"
      appearance={clerkAppearance}
      localization={clerkLocalization}
    >
      <html lang="en" className={`${inter.variable} ${playfair.variable}`}>
        <body className="min-h-screen">
          <ToastProvider>
            <ConfirmDialogProvider>{children}</ConfirmDialogProvider>
          </ToastProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
