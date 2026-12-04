/**
 * The Join Form's states. Its `state` prop and `onStateChange` action use
 * these names, and the template's state boxes show on them. Check your email
 * shares the Signup Form's name, `confirm-email`.
 */
export const joinFormStates = [
  "initial",
  "submitting",
  "confirm-email",
  "invite-only",
  "error",
  "unavailable",
] as const;

export type JoinFormState = (typeof joinFormStates)[number];

/** The endpoint the Join Form posts to, on the page's own origin. */
export const memberSignupsPath = "/api/public/site/v1/member-signups";

/** The Password Field's limits, frozen into a published site. */
export const passwordMinLength = 8;
export const passwordMaxLength = 200;

/** The longest email the endpoint takes. */
export const emailMaxLength = 320;

/**
 * Names that never go in the body's `fields`: the email and the password have
 * keys of their own, and `website` is the honeypot.
 */
export const reservedFieldNames: ReadonlySet<string> = new Set([
  "email",
  "password",
  "website",
]);

/** The Terms line's fixed links. */
export const termsUrl = "https://app.organizeos.org/terms";
export const privacyUrl = "https://app.organizeos.org/privacy";
