"use client";

import { MAIN_APP_URL } from "@rico-matrix/contracts";

import { Header } from "@/components/Navigation/AppHeader";
import { MigrationFlow } from "@/components/Migration/MigrationFlow";

/**
 * The migration page. Both migrators are configured in this app, so this is
 * where the whole flow runs — the main app surfaces status and links here.
 */
export default function MigratePage() {
  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <MigrationFlow />

          <p className="mt-8 text-center font-mono text-[11.5px] text-[#8b8f98]">
            Cashback and Game of Thrones rewards live on the{" "}
            <a href={`${MAIN_APP_URL}/rewards`} className="text-[#e8b64c] hover:underline">
              main app ↗
            </a>
          </p>
        </div>
      </div>
    </>
  );
}
