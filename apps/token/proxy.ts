// /proxy.ts
import { createGateMiddleware } from "@rico-matrix/auth-gate";

// Token is a single public info page — no wallet-gated routes, so this only
// needs the geo-block, same as apps/staking.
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
