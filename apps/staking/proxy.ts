// /proxy.ts
import { createGateMiddleware, DEFAULT_MIDDLEWARE_MATCHER } from "@rico-matrix/auth-gate";

// Staking is a single public page — unlike apps/main, there's no separate
// landing page to redirect a disconnected visitor to (redirecting "/" to
// itself would loop forever). The page already renders fine without a
// wallet — actions just self-disable via wagmi's own connection state — so
// this only needs the geo-block, not the wallet-cookie gate.
export default createGateMiddleware({
  protectedPrefixes: [],
  trackingEnabled: false,
});

export const config = {
  matcher: DEFAULT_MIDDLEWARE_MATCHER,
};
