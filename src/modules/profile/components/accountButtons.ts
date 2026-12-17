/**
 * @file accountButtons.ts
 *
 * Button class strings shared by the account pages and their dialogs.
 */

/** Provider primary button (brand orange). */
export const accountBtnPrimary =
  "flex h-[var(--size-input-h)] items-center gap-2 rounded-[var(--radius-md)] " +
  "bg-[var(--color-brand-orange)] px-5 text-sm font-semibold text-white " +
  "shadow-[var(--shadow-provider-sm)] transition-colors duration-[var(--dur-fast)] " +
  "hover:bg-[var(--color-brand-orange-hover,#E3460F)] " +
  "disabled:cursor-not-allowed disabled:opacity-60";

/** Provider secondary (outlined) button. */
export const accountBtnSecondary =
  "flex h-[var(--size-input-h)] items-center gap-2 rounded-[var(--radius-md)] " +
  "border border-[var(--color-divider)] bg-[var(--color-surface)] " +
  "px-4 text-sm font-medium text-[var(--color-ink-body)] " +
  "transition-colors duration-[var(--dur-fast)] hover:bg-[var(--color-surface-2)] " +
  "disabled:cursor-not-allowed disabled:opacity-60";
