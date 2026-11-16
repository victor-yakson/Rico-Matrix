// i18n/request.ts  (or src/i18n/request.ts if you're using /src)
import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";
import { defaultLocale, locales, type Locale } from "./config";

type Tree = { [key: string]: unknown };
const isTree = (v: unknown): v is Tree => typeof v === "object" && v !== null && !Array.isArray(v);

// Deep merge: values from `over` win, anything missing there comes from `base`. Arrays replace whole.
function merge(base: Tree, over: Tree): Tree {
  const out: Tree = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const current = out[key];
    out[key] = isTree(value) && isTree(current) ? merge(current, value) : value;
  }
  return out;
}

export default getRequestConfig(async () => {
  // ✅ Next 16: cookies() is async
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get("locale")?.value as Locale | undefined;

  const locale: Locale =
    cookieLocale && locales.includes(cookieLocale)
      ? cookieLocale
      : defaultLocale;

  const messages = (await import(`../messages/${locale}.json`)).default;

  return {
    locale,
    // Hausa covers the pages people actually see; anything not translated yet falls back to English
    // instead of showing a raw key.
    messages: locale === "ha" ? merge((await import("../messages/en.json")).default, messages) : messages,
  };
});
