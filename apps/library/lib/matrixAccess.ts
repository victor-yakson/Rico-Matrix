import "server-only";

// The library is a standalone app: publishing/buying no longer depends on
// chapter-unlock status in the main RicoMatrix app, so this no longer reads
// the main app's Hub contract at all. Kept as an async function returning
// the same shape so its callers (lib/listingSync.ts and the marketplace/
// upload-folder/verify-content/webhook routes) don't need to change.
export const getReaderLibraryAccess = async (_wallet: `0x${string}`) => {
  return {
    track1Unlocked: 0,
    track2Unlocked: 0,
    highestUnlocked: 0,
    canBuy: true,
    canPublish: true,
  };
};
