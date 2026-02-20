export type ApiError = {
  error: string;
  message?: string;
};

const FRIENDLY_ERROR_MESSAGES: Record<string, string> = {
  unauthorized: "Your session expired. Please log in again.",
  invalid_credentials: "The email or password you entered is incorrect.",
  email_in_use: "An account with this email already exists. Try logging in instead.",
  payment_required: "An active subscription is required to continue.",
  not_found: "We couldn't find what you requested.",
  activity_not_found: "That activity is no longer available.",
  validation_error: "Some information is missing or invalid. Please review and try again.",
  missing_checkout_url: "Checkout is temporarily unavailable. Please try again.",
  checkout_failed: "Could not start checkout right now. Please try again.",
  failed_to_load: "We couldn't load this content. Please refresh and try again.",
  submit_failed: "We couldn't save your submission. Please try again.",
  signup_failed: "We couldn't create your account right now. Please try again.",
  login_failed: "We couldn't sign you in right now. Please try again.",
  demo_login_failed: "Demo sign-in is temporarily unavailable.",
  certificate_failed: "We couldn't process certificate readiness right now. Please try again.",
  not_eligible: "You're not eligible for a certificate yet. Complete the remaining requirements first.",
  ai_features_disabled: "AI-assisted features are disabled by your district administrator.",
  organization_not_found: "We couldn't find that district workspace.",
  forbidden: "You don't have permission to access this district admin page.",
  invite_not_found: "This invite link is invalid or no longer available.",
  invite_revoked: "This invite was revoked by the district administrator.",
  invite_already_accepted: "This invite has already been accepted.",
  invite_expired: "This invite has expired. Request a new one from your district administrator.",
  invite_email_mismatch: "This invite is for a different email address.",
  invite_already_exists: "A pending invite for this email already exists.",
  seat_limit_reached: "No seats are currently available in this district workspace.",
  member_not_found: "That district member could not be found.",
  cannot_unassign_admin_seat: "Admin seats can't be removed. Assign a teacher seat instead.",
  internal_error: "Something went wrong on our side. Please try again shortly."
};

export function getErrorMessage(error: unknown, fallback: string): string {
  const maybeError = error as { message?: string; data?: ApiError };
  const key = maybeError?.data?.error || maybeError?.message || "";
  if (key && FRIENDLY_ERROR_MESSAGES[key]) return FRIENDLY_ERROR_MESSAGES[key];

  const serverMessage = maybeError?.data?.message;
  if (typeof serverMessage === "string" && serverMessage.trim()) return serverMessage;

  return fallback;
}

export async function apiJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const hasBody = options.body !== undefined && options.body !== null;
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;

  const res = await fetch(path, {
    ...options,
    headers: {
      ...(hasBody && !isFormData ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    },
    credentials: "include"
  });

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      data = { error: "invalid_response", message: text };
    }
  }

  if (!res.ok) {
    const err = (data && typeof data === "object" ? (data as ApiError) : null) ?? { error: "request_failed" };
    const e = new Error(err.error);
    (e as any).status = res.status;
    (e as any).data = err;
    throw e;
  }

  return data as T;
}
