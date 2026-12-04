/**
 * Global Jurisdiction Auto-Detection, i18n Translations, and Timezone Utilities
 * for VERITAS Global Seal Portal.
 */
export {
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
  type LangCode,
} from "./i18n";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== "undefined"
    ? `http://${window.location.hostname}:47802`
    : "http://localhost:47802");

export interface EmergencyContact {
  name: string;
  number: string;
  href: string;
  description: string;
  category: string;
  tags: string[];
}

export interface OfficialPortal {
  name: string;
  url: string;
  desc: string;
}

export interface JurisdictionProfile {
  code: string;
  country_name: string;
  region: string;
  legal_framework_short: string;
  certificate_title: string;
  certificate_subtitle: string;
  admissibility_clause: string;
  privacy_notice: string;
  default_currency: string;
  default_timezone: string;
  default_language: string;
  emergency_number: string;
  emergency_contacts: EmergencyContact[];
  official_portals: OfficialPortal[];
  constituency_level?: string;
  governing_authority?: string;
  subnational_note?: string;
}

export interface JurisdictionSummary {
  code: string;
  country_name: string;
  region: string;
  legal_framework_short: string;
  default_currency: string;
  default_timezone: string;
  emergency_number: string;
  featured: boolean;
}

export const DEFAULT_FEATURED_JURISDICTIONS: JurisdictionSummary[] = [
  { code: "GLOBAL", country_name: "International / Any Jurisdiction", region: "Global", legal_framework_short: "ISO/IEC 27037:2012 · UNCITRAL", default_currency: "USD", default_timezone: "UTC", emergency_number: "112", featured: true },
  { code: "SG", country_name: "Singapore", region: "ASEAN / Asia-Pacific", legal_framework_short: "Evidence Act §35 & §116A · PDPA", default_currency: "SGD", default_timezone: "Asia/Singapore", emergency_number: "999", featured: true },
  { code: "GB", country_name: "United Kingdom", region: "Europe", legal_framework_short: "Civil Evidence Act 1995 · PACE", default_currency: "GBP", default_timezone: "Europe/London", emergency_number: "999", featured: true },
  { code: "US", country_name: "United States", region: "North America", legal_framework_short: "FRE 901 & 902(13)-(14)", default_currency: "USD", default_timezone: "America/New_York", emergency_number: "911", featured: true },
  { code: "EU", country_name: "European Union (eIDAS / GDPR)", region: "Europe", legal_framework_short: "eIDAS Reg. 910/2014 · GDPR", default_currency: "EUR", default_timezone: "Europe/Berlin", emergency_number: "112", featured: true },
  { code: "IN", country_name: "India", region: "South Asia", legal_framework_short: "BSA 2023 §63(4) · IT Act §65B", default_currency: "INR", default_timezone: "Asia/Kolkata", emergency_number: "112", featured: true },
  { code: "AU", country_name: "Australia", region: "Oceania", legal_framework_short: "Evidence Act 1995 §146 · Privacy Act", default_currency: "AUD", default_timezone: "Australia/Sydney", emergency_number: "000", featured: true },
  { code: "CA", country_name: "Canada", region: "North America", legal_framework_short: "Canada Evidence Act §31.1–31.8", default_currency: "CAD", default_timezone: "America/Toronto", emergency_number: "911", featured: true },
  { code: "MY", country_name: "Malaysia", region: "ASEAN / Asia-Pacific", legal_framework_short: "Evidence Act 1950 §90A · PDPA", default_currency: "MYR", default_timezone: "Asia/Kuala_Lumpur", emergency_number: "999", featured: true },
  { code: "JP", country_name: "Japan", region: "East Asia", legal_framework_short: "Act on Electronic Signatures · APPI", default_currency: "JPY", default_timezone: "Asia/Tokyo", emergency_number: "110", featured: true },
  { code: "AE", country_name: "United Arab Emirates", region: "Middle East", legal_framework_short: "UAE Federal Decree-Law No. 46/2021", default_currency: "AED", default_timezone: "Asia/Dubai", emergency_number: "999", featured: true },
];

export const DEFAULT_GLOBAL_PROFILE: JurisdictionProfile = {
  code: "GLOBAL",
  country_name: "International / Any Jurisdiction",
  region: "Global",
  legal_framework_short: "ISO/IEC 27037:2012 · UNCITRAL",
  certificate_title: "INTERNATIONAL DIGITAL EVIDENCE INTEGRITY CERTIFICATE",
  certificate_subtitle: "ISO/IEC 27037:2012 · UNCITRAL Model Law · RFC 3161",
  admissibility_clause:
    "Prepared in conformity with ISO/IEC 27037:2012 digital evidence preservation guidelines and UNCITRAL electronic integrity standards.",
  privacy_notice: "Global privacy-by-design: PII scrubbed prior to assistive AI triage.",
  default_currency: "USD",
  default_timezone: "UTC",
  default_language: "en",
  emergency_number: "112",
  emergency_contacts: [
    {
      name: "International Emergency Standard",
      number: "112",
      href: "tel:112",
      description: "Standard emergency number across GSM networks worldwide (or local 911/999/000).",
      category: "emergency",
      tags: ["24/7", "Global"],
    },
    {
      name: "Child Helpline International",
      number: "140+ Countries",
      href: "https://www.childhelplineinternational.org/child-helplines/child-helpline-network/",
      description: "Verified directory of national child protection helplines worldwide.",
      category: "child",
      tags: ["Global", "Child Safety"],
    },
    {
      name: "econsumer.gov (Cross-Border Scams)",
      number: "econsumer.gov",
      href: "https://www.econsumer.gov",
      description: "International cross-border financial fraud & marketplace dispute reporting.",
      category: "cyber",
      tags: ["Cross-Border", "Scams"],
    },
  ],
  official_portals: [
    { name: "INTERPOL Cybercrime", url: "https://www.interpol.int/Crimes/Cybercrime", desc: "Global cybercrime cooperation directory" },
    { name: "Child Helpline International", url: "https://www.childhelplineinternational.org", desc: "National child helplines worldwide" },
    { name: "econsumer.gov", url: "https://www.econsumer.gov", desc: "Cross-border scam & fraud reporting" },
  ],
  constituency_level: "International / Cross-Border Courts & Arbitration",
  governing_authority: "National Law Enforcement, INTERPOL & Arbitration Tribunals",
  subnational_note: "Structured under ISO/IEC 27037:2012 & UNCITRAL Model Law for universal court admissibility.",
};

export function detectBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function detectBrowserLocale(): string {
  try {
    return navigator.language || "en";
  } catch {
    return "en";
  }
}

export function formatDualTime(isoString: string, viewerTz?: string): { local: string; utc: string } {
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return { local: isoString, utc: isoString };
    const tz = viewerTz || detectBrowserTimezone();
    const local = d.toLocaleString(undefined, {
      timeZone: tz,
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    });
    const utc = d.toISOString().replace("T", " ").slice(0, 16) + " UTC";
    return { local, utc };
  } catch {
    return { local: isoString, utc: isoString };
  }
}
