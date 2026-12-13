/**
 * @file TowTruckPlateDisplay.tsx
 * @description Renders a vehicle license plate with strict bidirectional isolation (<bdi>)
 * and an authentic, clean plate frame styling.
 */
import { useTranslation } from "react-i18next";

interface Props {
  plate: string | null | undefined;
  className?: string;
}

export function TowTruckPlateDisplay({ plate, className = "" }: Props) {
  const { t } = useTranslation();

  if (!plate || !plate.trim()) {
    return (
      <span className={`text-ink-400 text-xs italic ${className}`}>
        {t("towTruck.plateMissing")}
      </span>
    );
  }

  return (
    <span
      className={`border-ink-200 bg-ink-50/70 text-ink-800 inline-flex items-center rounded border px-2 py-0.5 font-mono text-xs font-semibold tracking-wider shadow-2xs select-all ${className}`}
      title={plate}
    >
      <bdi>{plate.trim()}</bdi>
    </span>
  );
}
