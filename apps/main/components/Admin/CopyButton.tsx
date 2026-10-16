"use client";

import { useEffect, useState } from "react";

const copyText = async (value: string) => {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    // Clipboard API can be blocked (insecure origin, permissions); fall back.
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  }
};

export function CopyButton({ value, label = "address" }: { value: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), 1500);
    return () => window.clearTimeout(timer);
  }, [state]);

  return (
    <button
      type="button"
      onClick={async () => setState((await copyText(value)) ? "copied" : "failed")}
      aria-label={`Copy ${label}`}
      title={`Copy ${label}`}
      className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-md border px-1.5 text-[0.65rem] font-semibold transition ${
        state === "copied"
          ? "border-emerald-400/60 text-emerald-300"
          : state === "failed"
            ? "border-red-400/60 text-red-300"
            : "border-slate-700 text-slate-400 hover:border-yellow-400 hover:text-yellow-300"
      }`}
    >
      {state === "copied" ? (
        "Copied"
      ) : state === "failed" ? (
        "Failed"
      ) : (
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="5" y="5" width="8.5" height="8.5" rx="1.5" />
          <path d="M3 10.5V3.5A1 1 0 0 1 4 2.5h7" />
        </svg>
      )}
      <span className="sr-only" aria-live="polite">
        {state === "copied" ? "Copied" : ""}
      </span>
    </button>
  );
}
