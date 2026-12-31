/**
 * The cancellation fee rates, for reading while working on requests. They are a
 * platform setting, so changing them happens in Settings.
 */
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Pencil, Percent } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@shared/auth/usePermissions";
import { TowTruckFeeRulesList } from "./TowTruckFeeRulesList";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TowTruckCancellationFeesDialog({ open, onOpenChange }: Props) {
  const { t, i18n } = useTranslation();
  const canEdit = usePermissions().canAll(["settings.view", "settings.edit"]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" className="gap-4 rounded-2xl border-0 bg-white" dir={i18n.dir()}>
        <DialogHeader className="pe-8 text-start sm:text-start">
          <div className="flex items-center gap-3">
            <div className="bg-brand-blue/10 text-brand-blue flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
              <Percent size={20} aria-hidden="true" />
            </div>
            <DialogTitle className="text-brand-blue text-lg font-bold">
              {t("towTruck.feeRulesTitle")}
            </DialogTitle>
          </div>
          <DialogDescription className="text-ink-500 text-sm leading-relaxed">
            {t("towTruck.feeRulesDescription")}
          </DialogDescription>
        </DialogHeader>

        <TowTruckFeeRulesList />

        {canEdit && (
          <Button asChild className="w-full gap-2">
            <Link to="/admin/settings?tab=cancellationFees">
              <Pencil size={15} aria-hidden="true" />
              {t("towTruck.feeRulesEdit")}
            </Link>
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
