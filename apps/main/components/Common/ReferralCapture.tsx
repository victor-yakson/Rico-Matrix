"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { isAddress } from "viem";

// Same key RegistrationSection reads, so a ref captured on any page is
// already filled in when the visitor reaches registration.
export const REFERRAL_STORAGE_KEY = "quantumatrix_referral_address";

// Keeps the referral link alive across the whole visit:
//  1. saves ?ref=<address> the moment any page loads (not only when the
//     registration form is mounted), and
//  2. puts ?ref= back into the URL on every route change — in-app links don't
//     carry the query string, so without this the ref vanishes from the
//     address bar as soon as the visitor clicks to another page.
export default function ReferralCapture() {
  const pathname = usePathname();

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const fromUrl = url.searchParams.get("ref")?.trim();

      if (fromUrl && isAddress(fromUrl)) {
        localStorage.setItem(REFERRAL_STORAGE_KEY, fromUrl);
        return;
      }

      const stored = localStorage.getItem(REFERRAL_STORAGE_KEY);
      if (stored && isAddress(stored) && !url.searchParams.has("ref")) {
        url.searchParams.set("ref", stored);
        window.history.replaceState(
          window.history.state,
          "",
          `${url.pathname}${url.search}${url.hash}`,
        );
      }
    } catch {
      // Storage unavailable (private mode, blocked cookies) — nothing to do.
    }
  }, [pathname]);

  return null;
}
