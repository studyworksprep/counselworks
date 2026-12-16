/**
 * The CounselWorks look for Clerk's sign-in, sign-up and account widgets.
 * Clerk draws these itself, so the house styles in globals.css do not reach
 * them: the values here restate the theme tokens (globals.css @theme) as
 * plain colors, which is the form Clerk recommends. Keep the two in step.
 */
const INK_900 = "#14173a";
const PRIMARY_600 = "#4f46e5";
const GRAY_300 = "#d1d5db";
const GRAY_600 = "#4b5563";
const FONT_SANS = 'var(--font-inter), "Inter", ui-sans-serif, system-ui, sans-serif';
const FONT_DISPLAY = 'var(--font-playfair), "Playfair Display", ui-serif, Georgia, serif';

export const clerkAppearance = {
  variables: {
    colorPrimary: PRIMARY_600,
    colorPrimaryForeground: "#ffffff",
    colorForeground: INK_900,
    colorMutedForeground: GRAY_600,
    colorBackground: "#ffffff",
    colorInput: "#ffffff",
    colorInputForeground: INK_900,
    colorBorder: GRAY_300,
    colorRing: PRIMARY_600,
    colorDanger: "#b91c1c",
    colorSuccess: "#15803d",
    borderRadius: "0.625rem",
    fontFamily: FONT_SANS,
    fontFamilyButtons: FONT_SANS,
    fontSize: "0.875rem",
  },
  elements: {
    headerTitle: {
      fontFamily: FONT_DISPLAY,
      fontSize: "1.375rem",
      fontWeight: 700,
      letterSpacing: "-0.01em",
      color: INK_900,
    },
    headerSubtitle: { color: GRAY_600 },
    formFieldLabel: { color: INK_900, fontWeight: 600 },
    // Clerk draws the field edge as a faint shadow; a real border reads on white.
    formFieldInput: { border: `1px solid ${GRAY_300}`, boxShadow: "none", color: INK_900 },
    formButtonPrimary: { fontWeight: 600, textTransform: "none" },
    socialButtonsBlockButton: { borderColor: GRAY_300, color: INK_900 },
    footerActionText: { color: GRAY_600 },
    footerActionLink: { color: PRIMARY_600, fontWeight: 600 },
  },
} as const;

/** The auth pages: the card sits on the page's own white panel. */
export const clerkAuthAppearance = {
  ...clerkAppearance,
  elements: {
    ...clerkAppearance.elements,
    rootBox: { width: "100%" },
    cardBox: { width: "100%", maxWidth: "26rem", boxShadow: "0 6px 20px rgb(20 23 58 / 0.10)", border: "1px solid #e5e7eb" },
  },
} as const;

/**
 * Wording for the auth pages. Clerk's own titles read "Sign in to
 * {application name}" and leave a dangling "to" when the instance has no
 * name set, so the product name is written out here.
 */
export const clerkLocalization = {
  signIn: {
    start: {
      title: "Sign in to CounselWorks",
      subtitle: "Welcome back. Enter your email to continue.",
    },
  },
  signUp: {
    start: {
      title: "Create your CounselWorks account",
      subtitle: "Set up your account to get started.",
    },
  },
} as const;
