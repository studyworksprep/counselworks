// Staff can see the public URLs and a bounded explanation. Never store body
// text, extracted quotes, provider payloads, exception messages or credentials.
export type PageDiagnostic = {
  url: string;
  status: string;
  extracted: number;
  accepted: number;
  rejections: string[];
};

export function pageDiagnostic(log: PageDiagnostic[] | undefined, url: string, status?: string) {
  if (!log) return;
  const found = log.find((p) => p.url === url);
  if (found) {
    if (status) found.status = status;
    return found;
  }
  if (log.length >= 14) return;
  const page: PageDiagnostic = { url, status: status ?? "Read", extracted: 0, accepted: 0, rejections: [] };
  log.push(page);
  return page;
}

export function rejectPage(page: PageDiagnostic | undefined, reason: string) {
  if (page && page.rejections.length < 12 && !page.rejections.includes(reason)) page.rejections.push(reason);
}
