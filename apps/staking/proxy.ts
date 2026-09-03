// /proxy.ts
import { createGateMiddleware } from "@rico-matrix/auth-gate";

// Staking is a single public page — unlike apps/main, there's no separate
// landing page to redirect a disconnected visitor to (redirecting "/" to
// itself would loop forever). The page already renders fine without a
// wallet — actions just self-disable via wagmi's own connection state — so
// this only needs the geo-block, not the wallet-cookie gate.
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
