/** Second-level labels that sit under a country code, as in acme.co.uk. */
const SECOND_LEVEL = new Set(["co", "com", "org", "net", "ac", "gov", "edu"]);

/**
 * A company name and website to start from, read off a work address's domain: sam@mail.brightline.co.uk gives
 * "Brightline" and brightline.co.uk. Only ever a pre-filled answer the person can change.
 */
export function guessCompany(domain: string | null): { name: string; website: string } {
  if (!domain) return { name: "", website: "" };
  const parts = domain.toLowerCase().split(".").filter(Boolean);
  if (parts.length < 2) return { name: "", website: "" };
  const underCountry = parts.length > 2 && parts.at(-1)!.length === 2 && SECOND_LEVEL.has(parts.at(-2)!);
  const root = parts.slice(underCountry ? -3 : -2);
  const name = root[0]!
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  return { name, website: root.join(".") };
}
