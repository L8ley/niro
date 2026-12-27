export const AUTH_ERRORS = {
  missing_code: "The sign-in code is missing. Please try again.",
  missing_account: "Your account details are missing. Please try again.",
  sign_in_failed: "Something went wrong while signing you in.",
  sign_in_required: "You must be signed in to connect.",
  connection_failed: "Couldn't connect this account. Please try again.",
}

export function authErrorUrl(
  origin: string,
  code: keyof typeof AUTH_ERRORS
): URL {
  return new URL(`/auth/error?code=${code}`, origin)
}
