/**
 * @file MiqwadLogo.tsx
 * @description Full Miqwad wordmark (Arabic + Latin + wheel mark) for light
 * surfaces such as dashboard sidebars. Same artwork as the finance PDF logo,
 * recoloured to brand blue; the orange magnifier stays brand orange.
 */
import { useTranslation } from "react-i18next";
import logoUrl from "@shared/assets/brand/miqwad-logo.svg";
import { cn } from "@shared/lib/utils";

export function MiqwadLogo({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <img
      src={logoUrl}
      alt={t("common.appName")}
      width={266}
      height={97}
      decoding="async"
      className={cn("block h-9 w-auto select-none", className)}
      draggable={false}
    />
  );
}
