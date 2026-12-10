/**
 * @file Dealer signup wizard: the shared dealer step-form engine
 * (useDealerWizard) wired to POST /api/auth/register/dealer. On success the
 * wizard hands over to the email-OTP phase via `registeredEmail`.
 */

import { useCallback, useState } from "react";
import { useRegisterDealerMutation } from "../../hooks/useAuthMutations";
import { DEALER_STEP_SCHEMAS, DEALER_STEPS } from "./dealerRegisterSchema";
import { useDealerWizard, type ValidDealerFormValues } from "./useDealerWizard";

export function useDealerRegisterWizard() {
  const { mutateAsync } = useRegisterDealerMutation();
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  const onSubmit = useCallback(
    async (values: ValidDealerFormValues) => {
      const res = await mutateAsync(values);
      setRegisteredEmail(res.email || values.email.trim());
    },
    [mutateAsync],
  );

  const wizard = useDealerWizard({ steps: DEALER_STEPS, schemas: DEALER_STEP_SCHEMAS, onSubmit });
  return { ...wizard, registeredEmail };
}
