import { ApiError, errorMessage } from "@/lib/api";

/**
 * Splits a failed save into per-field messages and one general message, like the portal's
 * forms: field errors show under their field; anything else shows above the button.
 * Nested address problems come back as a single "address" entry (zod flatten keeps top-level keys).
 */
export function formErrors(error: unknown, addressMessage = "Check your address: use a 2-letter state and 5-digit ZIP.") {
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : undefined;
  const field = (k: string) => fieldErrors?.[k]?.[0];
  return {
    field,
    address: fieldErrors?.address ? addressMessage : undefined,
    general: error && !fieldErrors ? errorMessage(error) : undefined,
  };
}
