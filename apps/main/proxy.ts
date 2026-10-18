// /proxy.ts
import { createGateMiddleware } from "@rico-matrix/auth-gate";

export default createGateMiddleware({
  protectedPrefixes: [
    "/chapters",
    "/royalty",
    "/team-bonus",
    "/profile",
    "/skills",
    "/documentation",
    "/admin",
  ],
});

// Next.js requires this matcher to be a literal array in this file (not an
// imported reference) so it can statically extract it at build time — kept
// in sync by hand with @rico-matrix/auth-gate's DEFAULT_MIDDLEWARE_MATCHER.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico).*)"],
};
