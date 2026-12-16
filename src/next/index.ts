/**
 * Next.js / RSC entry for password-gated document loads.
 */
export {
  cookieHeaderFromNext,
  withPasswordGateByID,
  withPasswordGateFind,
  type NextCookiesLike,
  type PasswordGatedPayload,
} from './withPasswordGate.js'
