// /proxy.ts
import { createGateMiddleware, DEFAULT_MIDDLEWARE_MATCHER } from "@rico-matrix/auth-gate";

export default createGateMiddleware({
  protectedPrefixes: [
    "/chapters",
    "/royalty",
    "/rewards",
    "/profile",
    "/skills",
    "/documentation",
  ],
});

export const config = {
  matcher: DEFAULT_MIDDLEWARE_MATCHER,
};
