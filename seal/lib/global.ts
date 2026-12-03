/**
 * Global Jurisdiction Auto-Detection, i18n Translations, and Timezone Utilities
 * for VERITAS Global Seal Portal.
 */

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

export type LangCode = "en" | "zh" | "ms" | "ta" | "es" | "hi";

export const SUPPORTED_LANGUAGES: { code: LangCode; label: string; native: string }[] = [
  { code: "en", label: "English", native: "EN" },
  { code: "zh", label: "中文 (简体)", native: "中文" },
  { code: "ms", label: "Bahasa Melayu", native: "BM" },
  { code: "ta", label: "தமிழ்", native: "தமிழ்" },
  { code: "es", label: "Español", native: "ES" },
  { code: "hi", label: "हिन्दी", native: "हिन्दी" },
];

export const TRANSLATIONS: Record<LangCode, Record<string, string>> = {
  en: {
    brandSub: "Evidence you can trust. Investigation you can defend.",
    heroTitle: "Something happened online.\nLet's make sure it counts.",
    heroDesc: "VERITAS Global is a browser-based digital evidence preservation portal. Powered by SHA-256 cryptography, RFC 3161 timestamps, and Ed25519 verification.",
    reportIncident: "Report an Incident →",
    trackReport: "Track a Report",
    verifyOffline: "Offline Verify",
    respondentPortal: "Respondent Portal",
    supportHelplines: "Support & Helplines",
    home: "Home",
    howCanWeHelp: "How can we help you?",
    chooseSituation: "Select your situation or dispute module. All reports are cryptographically sealed in-browser.",
    zeroStorageNote: "Your file never leaves your device during sealing.",
    moduleGuard: "GUARD · Child & Vulnerable Safety",
    moduleFair: "FAIR · Harassment & Workplace",
    moduleTrace: "TRACE · Financial Fraud & Scams",
    moduleCivic: "CIVIC · Marketplace & Rental Escrow",
  },
  zh: {
    brandSub: "可信证据 · 公正调查 · 全球通行",
    heroTitle: "网络事件发生后，\n让每一份证据都有据可查。",
    heroDesc: "VERITAS Global 是基于浏览器的数字取证封存平台，采用本地 SHA-256 加密哈希、RFC 3161 可信时间戳与 Ed25519 离线签名验证，原始文件无需离开您的设备。",
    reportIncident: "立即封存举证 →",
    trackReport: "查询案件进度",
    verifyOffline: "离线真伪验证",
    respondentPortal: "被诉方答辩入口",
    supportHelplines: "求助热线与法律支持",
    home: "首页",
    howCanWeHelp: "我们需要如何协助您？",
    chooseSituation: "请选择最符合您当前情况的取证或争议模块，所有证据均在浏览器本地完成哈希封存。",
    zeroStorageNote: "封存期间您的原始文件绝不会离开您的设备。",
    moduleGuard: "GUARD · 未成年人与弱势群体保护",
    moduleFair: "FAIR · 职场骚扰与名誉争议",
    moduleTrace: "TRACE · 金融诈骗与支付争议",
    moduleCivic: "CIVIC · 网购与租房押金争议",
  },
  ms: {
    brandSub: "Bukti yang boleh dipercayai. Siasatan yang boleh dipertahankan.",
    heroTitle: "Sesuatu berlaku secara dalam talian.\nPastikan bukti anda terpelihara.",
    heroDesc: "VERITAS Global ialah portal pemeliharaan bukti digital berasaskan pelayar dengan kriptografi SHA-256, cap masa RFC 3161, dan pengesahan luar talian Ed25519.",
    reportIncident: "Lapor Insiden →",
    trackReport: "Jejak Laporan",
    verifyOffline: "Sahkan Luar Talian",
    respondentPortal: "Portal Responden",
    supportHelplines: "Bantuan & Talian Kecemasan",
    home: "Utama",
    howCanWeHelp: "Bagaimana kami boleh membantu anda?",
    chooseSituation: "Pilih situasi atau modul pertikaian anda. Semua bukti dimeterai secara kriptografi dalam pelayar.",
    zeroStorageNote: "Fail anda tidak pernah meninggalkan peranti anda semasa pemeteraian.",
    moduleGuard: "GUARD · Keselamatan Kanak-kanak",
    moduleFair: "FAIR · Gangguan & Tempat Kerja",
    moduleTrace: "TRACE · Penipuan Kewangan & Scam",
    moduleCivic: "CIVIC · Pertikaian Pasaran & Sewa",
  },
  ta: {
    brandSub: "நம்பகமான ஆதாரம். பாதுகாக்கக்கூடிய விசாரணை.",
    heroTitle: "ஆன்லைனில் ஏதோ நடந்துவிட்டதா?\nஉங்கள் ஆதாரம் செல்லுபடியாக உறுதிசெய்யுங்கள்.",
    heroDesc: "VERITAS Global என்பது உலாவி அடிப்படையிலான டிஜிட்டல் ஆதாரப் பாதுகாப்பு தளமாகும். SHA-256 குறியாக்கம் மற்றும் RFC 3161 நேர முத்திரையுடன் உங்கள் கோப்பு சாதனத்தை விட்டு வெளியேறாமல் பாதுகாக்கப்படுகிறது.",
    reportIncident: "புகார் பதிவு செய்க →",
    trackReport: "புகார் நிலை அறிக",
    verifyOffline: "ஆஃப்லைன் சரிபார்ப்பு",
    respondentPortal: "எதிர்மனுதாரர் பக்கம்",
    supportHelplines: "அவசர உதவி எண்கள்",
    home: "முகப்பு",
    howCanWeHelp: "உங்களுக்கு எப்படி உதவலாம்?",
    chooseSituation: "உங்கள் சூழ்நிலைக்கு ஏற்ற விருப்பத்தைத் தேர்ந்தெடுக்கவும். அனைத்து ஆதாரங்களும் உலாவியிலேயே சீல் செய்யப்படுகின்றன.",
    zeroStorageNote: "சீல் செய்யும்போது உங்கள் கோப்பு சாதனத்தை விட்டு வெளியேறாது.",
    moduleGuard: "GUARD · குழந்தைகள் பாதுகாப்பு",
    moduleFair: "FAIR · பணியிடம் & துன்புறுத்தல்",
    moduleTrace: "TRACE · நிதி மோசடி & பணப்பரிமாற்றம்",
    moduleCivic: "CIVIC · வாடகை & இணைய வர்த்தகம்",
  },
  es: {
    brandSub: "Evidencia confiable. Investigación defendible.",
    heroTitle: "Algo ocurrió en línea.\nAseguremos que tenga validez.",
    heroDesc: "VERITAS Global preserva evidencia digital directamente en su navegador con criptografía SHA-256, sellos de tiempo RFC 3161 y verificación sin conexión Ed25519.",
    reportIncident: "Reportar Incidente →",
    trackReport: "Seguir Reporte",
    verifyOffline: "Verificar Sin Conexión",
    respondentPortal: "Portal del Demandado",
    supportHelplines: "Ayuda y Líneas de Emergencia",
    home: "Inicio",
    howCanWeHelp: "¿Cómo podemos ayudarle?",
    chooseSituation: "Seleccione su situación o módulo de disputa. Todas las pruebas se sellan criptográficamente en el navegador.",
    zeroStorageNote: "Su archivo nunca abandona su dispositivo durante el sellado.",
    moduleGuard: "GUARD · Protección Infantil y Seguridad",
    moduleFair: "FAIR · Acoso y Disputas Laborales",
    moduleTrace: "TRACE · Fraude Financiero y Estafas",
    moduleCivic: "CIVIC · Comercio Electrónico y Alquileres",
  },
  hi: {
    brandSub: "विश्वसनीय साक्ष्य। सुरक्षित और निष्पक्ष जांच।",
    heroTitle: "ऑनलाइन कुछ गलत हुआ?\nसुनिश्चित करें कि आपका साक्ष्य मान्य रहे।",
    heroDesc: "VERITAS Global ब्राउज़र-आधारित डिजिटल साक्ष्य संरक्षण पोर्टल है। SHA-256 क्रिप्टोग्राफी और RFC 3161 टाइमस्टैम्प के साथ आपकी फ़ाइल कभी डिवाइस से बाहर नहीं जाती।",
    reportIncident: "शिकायत दर्ज करें →",
    trackReport: "रिपोर्ट ट्रैक करें",
    verifyOffline: "ऑफ़लाइन सत्यापन",
    respondentPortal: "प्रतिवादी पोर्टल",
    supportHelplines: "हेल्पलाइन और सहायता",
    home: "होम",
    howCanWeHelp: "हम आपकी कैसे मदद कर सकते हैं?",
    chooseSituation: "अपनी स्थिति या विवाद मॉड्यूल चुनें। सभी साक्ष्य ब्राउज़र में ही क्रिप्टोग्राफ़िक रूप से सील किए जाते हैं।",
    zeroStorageNote: "सीलिंग के दौरान आपकी फ़ाइल कभी आपके डिवाइस से बाहर नहीं जाती।",
    moduleGuard: "GUARD · बाल एवं सुरक्षा संरक्षण",
    moduleFair: "FAIR · कार्यस्थल और उत्पीड़न विवाद",
    moduleTrace: "TRACE · वित्तीय धोखाधड़ी और स्कैम",
    moduleCivic: "CIVIC · मार्केटप्लेस और किराया विवाद",
  },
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
