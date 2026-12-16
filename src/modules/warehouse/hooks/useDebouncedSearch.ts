import { useEffect, useRef, useState } from "react";
import { WAREHOUSE_SEARCH_MAX } from "../api/warehouseApi";

export const WAREHOUSE_SEARCH_DEBOUNCE_MS = 400;

/**
 * Local input text that commits ~400 ms after the last keystroke, and follows
 * the committed value when it changes from outside (Back, "Clear", a shared link).
 */
export function useDebouncedSearch(committed: string, onCommit: (value: string) => void) {
  const [input, setInput] = useState(committed);
  const last = useRef(committed);

  useEffect(() => {
    if (committed !== last.current) {
      last.current = committed;
      setInput(committed);
    }
  }, [committed]);

  useEffect(() => {
    const next = input.trim();
    if (next === last.current) return;
    const timer = window.setTimeout(() => {
      last.current = next;
      onCommit(next);
    }, WAREHOUSE_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [input, onCommit]);

  return [input, (value: string) => setInput(value.slice(0, WAREHOUSE_SEARCH_MAX))] as const;
}
