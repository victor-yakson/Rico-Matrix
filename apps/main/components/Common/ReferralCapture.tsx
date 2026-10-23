"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { isAddress } from "viem";

// Same key RegistrationSection reads, so a ref captured on any page is
// already filled in when the visitor reaches registration.
export const REFERRAL_STORAGE_KEY = "quantumatrix_referral_address";

// Saves ?ref=<address> the moment any page loads, instead of only when the
// registration form happens to be mounted. Without this, a visitor who lands
// on the landing page (or any other route) and navigates away loses the link.
export default function ReferralCapture() {
  const pathname = usePathname();

  useEffect(() => {
    try {
      const ref = new URLSearchParams(window.location.search).get("ref")?.trim();
      if (ref && isAddress(ref)) {
        localStorage.setItem(REFERRAL_STORAGE_KEY, ref);
      }
    } catch {
      // Storage unavailable (private mode, blocked cookies) — nothing to do.
    }
  }, [pathname]);

  return null;
}
