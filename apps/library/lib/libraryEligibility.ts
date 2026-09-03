// The library is a standalone app — buying or publishing a book no longer
// requires having unlocked any chapter in the main RicoMatrix app. These
// stay as functions (rather than being inlined at call sites) so the many
// existing call sites across the app don't need to change.
export const canBuyLibraryBook = () => true;
export const canPublishLibraryBook = () => true;
