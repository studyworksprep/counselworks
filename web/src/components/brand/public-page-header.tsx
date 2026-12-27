import Image from "next/image";

const STUDYWORKS_LOGO = "/studyworks-logo.svg";

/**
 * The branding a page opened from an emailed link shows. A firm's own logo and
 * color always win; only Studyworks has a built-in fallback.
 */
export function publicFirmBrand(firm: { name: string; primaryColor: string | null; logoUrl: string | null }) {
  const studyworks = /study\s*works/i.test(firm.name);
  return {
    logoUrl: firm.logoUrl ?? (studyworks ? STUDYWORKS_LOGO : null),
    primaryColor: firm.primaryColor ?? (studyworks ? "#102a43" : null),
  };
}

/** The firm's logo and a privacy note, atop the proposal and signing pages. */
export function PublicPageHeader({
  firmName,
  logoUrl,
  note,
}: {
  firmName: string;
  logoUrl: string | null;
  note: string;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200/80 py-6 sm:py-8">
      {logoUrl ? logoUrl === STUDYWORKS_LOGO ? (
        <Image src={logoUrl} alt={firmName} width={220} height={53} priority className="h-auto w-48 sm:w-56" />
      ) : (
        // Configured remote logos have varying hosts and aspect ratios.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt={firmName} className="max-h-14 max-w-56 object-contain object-left" />
      ) : <p className="font-serif text-2xl font-semibold text-primary-900">{firmName}</p>}
      <p className="flex items-center gap-2 text-xs font-medium text-gray-600">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-4 w-4"><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
        {note}
      </p>
    </header>
  );
}
