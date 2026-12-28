import { useState } from "react";

/**
 * `onCloseAutoFocus` for a dialog opened without a Radix trigger: focus goes
 * back to whatever opened it, or to `fallbackId` when that row has moved away.
 */
export function useReturnFocus(fallbackId: string): (event: Event) => void {
  const [opener] = useState(() => document.activeElement);
  return (event) => {
    event.preventDefault();
    const target = opener?.isConnected ? opener : document.getElementById(fallbackId);
    if (target instanceof HTMLElement) target.focus();
  };
}
