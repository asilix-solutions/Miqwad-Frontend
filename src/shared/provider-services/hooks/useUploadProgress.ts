/**
 * @file useUploadProgress.ts
 * @description Save-button text while an offering is being saved: the upload
 * percentage when images are being sent, otherwise a plain "saving".
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";

export function useUploadProgress() {
  const { t } = useTranslation();
  const [percent, setPercent] = useState<number | null>(null);
  // At 100% the bytes are out and the server is still working.
  const isUploading = percent !== null && percent < 100;
  return {
    setPercent,
    label: isUploading
      ? t("providerService.saving.uploading", { percent })
      : t("providerService.saving.saving"),
  };
}
