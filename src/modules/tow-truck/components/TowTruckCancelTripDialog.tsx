/**
 * Admin "cancel trip" (PUT /trips/{id}/cancel, backend update 2026-12-02).
 * Cancels the trip only: the order goes back to Ready, stays paid and loses its
 * driver, so the admin can assign a new one. A note is required (≤500 chars).
 * The backend's localised 400/409 message is shown as is. An uncertain outcome
 * may be sent again safely (cancelling a cancelled trip changes nothing).
 */
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, CheckCircle2, Route } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AppError } from "@shared/types/api";
import { CANCEL_NOTE_MAX, parseCancelNote, type TowTruckTrip } from "../api/tripsApi";
import { useCancelTripMutation } from "../hooks/useTowTruckTrip";
import type { TowTruckOrder } from "../lib/towTruckModel";

interface Props {
  order: TowTruckOrder;
  trip: TowTruckTrip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const TRANSPORT_MESSAGE =
  /^(Request failed with status code \d+|Network Error|timeout of \d+ms exceeded)$/;

/** Server text for a definite 400/404/409 rejection; `null` = uncertain or generic. */
function serverMessage(error: unknown): string | null {
  if (!(error instanceof AppError)) return null;
  if (error.status !== undefined && ![400, 404, 409].includes(error.status)) return null;
  const text = error.message?.trim();
  return text && !TRANSPORT_MESSAGE.test(text) ? text : null;
}

function isUncertain(error: unknown): boolean {
  if (!(error instanceof AppError)) return true;
  return (
    error.code === "OP_UNCERTAIN" ||
    error.status === undefined ||
    (error.status >= 500 && error.code !== "OP_REJECTED")
  );
}

export function TowTruckCancelTripDialog({ order, trip, open, onOpenChange }: Props) {
  const { t, i18n } = useTranslation();
  const noteId = useId();
  const mutation = useCancelTripMutation(order.id);
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const parsed = parseCancelNote(note);
  const noteError =
    touched && parsed === null
      ? note.trim().length > CANCEL_NOTE_MAX
        ? "tripCancelNoteTooLong"
        : "tripCancelNoteRequired"
      : null;
  const busy = mutation.isPending;
  const done = mutation.isSuccess;

  const handleOpenChange = (next: boolean) => {
    if (busy) return;
    if (!next) {
      mutation.reset();
      setNote("");
      setTouched(false);
    }
    onOpenChange(next);
  };

  const submit = () => {
    setTouched(true);
    if (parsed === null || busy) return;
    mutation.mutate({ tripId: trip.id, cancelNote: parsed });
  };

  const error = mutation.error;
  const errorText = error
    ? (serverMessage(error) ??
      t(isUncertain(error) ? "towTruck.tripCancelUncertain" : "towTruck.tripCancelFailed"))
    : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="md" className="gap-5 rounded-2xl border-0 bg-white" dir={i18n.dir()}>
        <DialogHeader className="pe-8 text-start sm:text-start">
          <div className="flex items-center gap-3">
            <div className="bg-warning-50 text-warning-500 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
              <Route size={22} aria-hidden="true" />
            </div>
            <div>
              <DialogTitle className="text-brand-blue text-lg font-bold">
                {t("towTruck.tripCancelTitle")}
              </DialogTitle>
              <span className="text-ink-500 text-sm">
                {t("towTruck.wsOrder")}{" "}
                <bdi className="text-ink-900 font-semibold">{order.number}</bdi>
              </span>
            </div>
          </div>
          <DialogDescription className="text-ink-700 text-start text-sm leading-relaxed">
            {t("towTruck.tripCancelDescription")}
          </DialogDescription>
        </DialogHeader>

        {done ? (
          <div
            className="border-success-500/30 bg-success-50 flex items-start gap-3 rounded-xl border p-4"
            role="status"
          >
            <CheckCircle2 size={18} className="text-success-500 mt-0.5 shrink-0" aria-hidden />
            <div className="space-y-1 text-sm">
              <p className="text-ink-900 font-bold">{t("towTruck.tripCancelSuccess")}</p>
              <p className="text-ink-700 text-[11px]">{t("towTruck.tripCancelSuccessHint")}</p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <label htmlFor={noteId} className="text-ink-900 block text-sm font-semibold">
              {t("towTruck.tripCancelNoteLabel")}
            </label>
            <Textarea
              id={noteId}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              onBlur={() => setTouched(true)}
              disabled={busy}
              rows={3}
              maxLength={CANCEL_NOTE_MAX + 50}
              aria-required="true"
              aria-invalid={!!noteError}
              aria-describedby={`${noteId}-help`}
              placeholder={t("towTruck.tripCancelNotePlaceholder")}
              className="border-ink-200 rounded-[10px] bg-white text-sm"
            />
            <p
              id={`${noteId}-help`}
              className={`flex justify-between gap-3 text-[11px] ${noteError ? "text-danger-600" : "text-ink-500"}`}
            >
              <span>
                {noteError ? t(`towTruck.${noteError}`) : t("towTruck.tripCancelNoteHelp")}
              </span>
              <bdi dir="ltr" className="tabular-nums">
                {note.trim().length}/{CANCEL_NOTE_MAX}
              </bdi>
            </p>
          </div>
        )}

        {errorText && !done && (
          <div
            className="border-danger-200 bg-danger-50 flex items-start gap-3 rounded-xl border p-4 text-sm"
            role="alert"
          >
            <AlertCircle size={18} className="text-danger-600 mt-0.5 shrink-0" aria-hidden />
            <p className="text-danger-700 font-medium">{errorText}</p>
          </div>
        )}

        <DialogFooter className={`grid gap-3 pt-1 ${done ? "grid-cols-1" : "sm:grid-cols-2"}`}>
          {!done && (
            <Button variant="destructive" onClick={submit} loading={busy} className="w-full">
              {t("towTruck.tripCancelConfirm")}
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={busy}
            className="w-full"
          >
            {t(done ? "towTruck.close" : "towTruck.cancelClose")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
