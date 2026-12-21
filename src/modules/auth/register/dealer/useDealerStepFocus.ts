/**
 * @file Step-change focus for the dealer signup wizard and the admin
 * "Add dealer" page.
 */

import { useEffect, useRef, type RefObject } from "react";

/**
 * On step change: bring the step into view and move focus to its title so
 * keyboard and screen-reader users land at the start of the new step.
 * Skipped when the wizard already focused an invalid field on that step
 * (validation or a server error sent the user there): the field wins, so
 * the user sees exactly what to fix instead of being scrolled to the top.
 */
export function useDealerStepFocus(step: number, headingRef: RefObject<HTMLElement | null>) {
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (document.activeElement?.getAttribute("aria-invalid") === "true") return;
    window.scrollTo({ top: 0, behavior: "smooth" });
    headingRef.current?.focus({ preventScroll: true });
  }, [step, headingRef]);
}
