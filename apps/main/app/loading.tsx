// app/loading.tsx
import Image from "next/image";

export default function RootLoading() {
  return (
    <div className="loading-shell">
      <div className="loading-card">
        <div className="loading-mark" aria-hidden="true">
          <Image
            src="/logo.png"
            alt=""
            width={40}
            height={40}
            className="object-contain"
            priority
          />
        </div>
        <p className="loading-kicker">Loading RicoMatrix</p>
        <h1 className="loading-title">Own • Resell • Earn</h1>
        <p className="loading-subtitle">
          Preparing your franchise, Chapter Licenses, and on-chain data.
        </p>

        <div className="loading-bar">
          <div className="loading-bar-fill" />
        </div>

        <div className="loading-row">
          <span className="loading-orb" />
          <span className="loading-text">Syncing with BNB Smart Chain...</span>
        </div>

        <div className="loading-dots" aria-hidden="true">
          <span className="loading-dot" />
          <span className="loading-dot" />
          <span className="loading-dot" />
        </div>
      </div>
    </div>
  );
}
