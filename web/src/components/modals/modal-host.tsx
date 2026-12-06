"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

const ModalHostContext = createContext<HTMLElement | null>(null);

/** The element modals below a `ModalHost` render into, if there is one. */
export function useModalHost(): HTMLElement | null {
  return useContext(ModalHostContext);
}

/**
 * Gives the modals opened beneath it a place to render outside their own
 * layout container.
 *
 * A modal normally renders where it is opened, which works because its
 * overlay is `position: fixed` with a high z-index. That breaks when an
 * ancestor forms its own stacking context: a sticky side panel, for example,
 * traps the overlay beneath the sidebar and any other raised element on the
 * page. Wrap such a page in `ModalHost` and its modals are portalled to a
 * sibling element after the content. The host stays inside the page (and so
 * inside the firm theme and React tree), unlike a portal to `document.body`.
 */
export function ModalHost({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  return (
    <ModalHostContext.Provider value={host}>
      {children}
      <div ref={setHost} />
    </ModalHostContext.Provider>
  );
}
