// /proxy.ts
import { createGateMiddleware, DEFAULT_MIDDLEWARE_MATCHER } from "@rico-matrix/auth-gate";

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

export const config = {
  matcher: DEFAULT_MIDDLEWARE_MATCHER,
};
