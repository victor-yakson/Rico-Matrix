// /proxy.ts
import { createGateMiddleware } from "@rico-matrix/auth-gate";

// The library is standalone now, with no cross-app nav back to main — so
// bouncing a disconnected visitor there (the old behavior) just stranded them
// on a different domain with no way back. Every page already renders fine
// without a wallet and guards its own write actions behind `!address` checks
// (same pattern as apps/staking), so this only needs the geo-block, not a
// wallet-cookie gate.
export default createGateMiddleware({
  protectedPrefixes: [],
  trackingEnabled: false,
});

// Next.js requires this matcher to be a literal array in this file (not an
// imported reference) so it can statically extract it at build time — kept
// in sync by hand with @rico-matrix/auth-gate's DEFAULT_MIDDLEWARE_MATCHER.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico).*)"],
};
