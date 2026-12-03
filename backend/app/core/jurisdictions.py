"""
Global Location-Aware Jurisdiction, Legal Compliance & Emergency Directory Engine.

Covers every ISO 3166-1 country/territory (~249) dynamically based on user location
(explicit country code, IANA timezone, or browser locale), with curated statutory
profiles for major jurisdictions and regional + ISO/IEC 27037:2012 fallbacks so
VERITAS Global works legally and operationally in every country on Earth.
"""
from __future__ import annotations

from dataclasses import dataclass, asdict
from typing import Optional


@dataclass(frozen=True)
class EmergencyContact:
    name: str
    number: str
    href: str
    description: str
    category: str  # emergency | cyber | child | legal | mental_health
    tags: tuple[str, ...]


@dataclass(frozen=True)
class JurisdictionProfile:
    code: str                     # ISO 3166-1 alpha-2 or EU / GLOBAL
    country_name: str
    region: str
    legal_framework_short: str
    certificate_title: str
    certificate_subtitle: str
    admissibility_clause: str
    privacy_notice: str
    default_currency: str
    default_timezone: str
    default_language: str
    emergency_number: str
    emergency_contacts: tuple[EmergencyContact, ...]
    official_portals: tuple[dict, ...]
    constituency_level: str = "National & Sub-National Courts"
    governing_authority: str = "National Judiciary & Law Enforcement"
    subnational_note: str = "Applies across all national, state, provincial, and local court constituencies."

    def to_dict(self) -> dict:
        d = asdict(self)
        d["emergency_contacts"] = [asdict(c) for c in self.emergency_contacts]
        d["official_portals"] = list(self.official_portals)
        return d


# ── Curated Detailed Statutory & Helpline Profiles ────────────────────────────

CURATED_PROFILES: dict[str, JurisdictionProfile] = {
    "SG": JurisdictionProfile(
        code="SG",
        country_name="Singapore",
        region="ASEAN / Asia-Pacific",
        legal_framework_short="Evidence Act §35 & §116A · PDPA",
        certificate_title="ELECTRONIC RECORD INTEGRITY CERTIFICATE",
        certificate_subtitle="Singapore Evidence Act (Cap. 97) Sections 35 & 116A · PDPA Compliant",
        admissibility_clause=(
            "Prepared in support of authentication under Section 116A and electronic record "
            "output reliability under Section 35 of the Evidence Act (Cap. 97, Singapore). "
            "Zero unverified payload retention aligns with Singapore PDPA data-minimization obligations."
        ),
        privacy_notice="PDPA Notice: Personal identifiers are scrubbed prior to assistive AI triage.",
        default_currency="SGD",
        default_timezone="Asia/Singapore",
        default_language="en",
        emergency_number="999",
        emergency_contacts=(
            EmergencyContact("Singapore Police Force Emergency", "999", "tel:999", "Immediate police response in Singapore.", "emergency", ("24/7", "Police", "Emergency")),
            EmergencyContact("ScamShield / Anti-Scam Helpline", "1799", "tel:1799", "SPF & NCPC official 24/7 anti-scam advice and reporting line.", "cyber", ("24/7", "Anti-Scam", "Financial Fraud")),
            EmergencyContact("Child Protective Service (MSF)", "1800-777-0000", "tel:18007770000", "National Anti-Violence & Sexual Harassment Helpline (NAVH).", "child", ("24/7", "Child Safety", "NAVH")),
            EmergencyContact("Samaritans of Singapore (SOS)", "1767", "tel:1767", "24/7 confidential crisis & emotional support.", "mental_health", ("24/7", "Confidential", "Crisis")),
            EmergencyContact("Tinkle Friend", "1800-274-4788", "tel:18002744788", "Helpline for primary-school-aged children in Singapore.", "child", ("Youth", "Toll-Free")),
        ),
        official_portals=(
            {"name": "SPF e-Services / Police Report", "url": "https://eservices.police.gov.sg", "desc": "Singapore Police Force official online reporting portal"},
            {"name": "ScamShield Singapore", "url": "https://www.scamshield.gov.sg", "desc": "Official anti-scam verification and reporting"},
            {"name": "IMDA Digital Trust", "url": "https://www.imda.gov.sg", "desc": "Infocomm Media Development Authority"},
            {"name": "Legal Aid Bureau (MinLaw)", "url": "https://lab.mlaw.gov.sg", "desc": "Singapore Ministry of Law legal assistance"},
        ),
        constituency_level="Unitary City-State Judiciary (Supreme Court / State Courts / Family Justice Courts)",
        governing_authority="Singapore Police Force (SPF) · Attorney-General's Chambers (AGC) · PDPC",
        subnational_note="Applies uniformly across all 5 Community Development Councils (CDCs) and Singapore court divisions.",
    ),
    "US": JurisdictionProfile(
        code="US",
        country_name="United States",
        region="North America",
        legal_framework_short="FRE 901 & 902(13)-(14)",
        certificate_title="CERTIFIED ELECTRONIC EVIDENCE INTEGRITY RECORD",
        certificate_subtitle="U.S. Federal Rules of Evidence Rules 901(b)(9) & 902(13)-(14)",
        admissibility_clause=(
            "Attests to the cryptographic SHA-256 hash value generated by a certified electronic "
            "process pursuant to Federal Rules of Evidence Rule 902(13) (certified records generated "
            "by an electronic process) and Rule 902(14) (certified data copied from an electronic device)."
        ),
        privacy_notice="PII scrubbed before external LLM triage; raw media hash-only option enforced.",
        default_currency="USD",
        default_timezone="America/New_York",
        default_language="en",
        emergency_number="911",
        emergency_contacts=(
            EmergencyContact("Emergency Services (Police / Fire / EMS)", "911", "tel:911", "Immediate emergency response across the United States.", "emergency", ("24/7", "Emergency")),
            EmergencyContact("NCMEC CyberTipline", "1-800-843-5678", "tel:18008435678", "National Center for Missing & Exploited Children reporting hotline.", "child", ("24/7", "Child Safety", "NCMEC")),
            EmergencyContact("FBI IC3 (Internet Crime Complaint Center)", "ic3.gov", "https://www.ic3.gov", "Federal Bureau of Investigation cyber fraud and online extortion portal.", "cyber", ("Cybercrime", "Financial Fraud")),
            EmergencyContact("Suicide & Crisis Lifeline", "988", "tel:988", "24/7 free and confidential crisis support.", "mental_health", ("24/7", "Free")),
        ),
        official_portals=(
            {"name": "FBI IC3 Portal", "url": "https://www.ic3.gov", "desc": "Report internet crime and financial scams"},
            {"name": "NCMEC CyberTipline", "url": "https://report.cybertip.org", "desc": "Report child exploitation online"},
            {"name": "FTC ReportFraud", "url": "https://reportfraud.ftc.gov", "desc": "Federal Trade Commission fraud & marketplace reporting"},
        ),
        constituency_level="Federal Districts & 50 State / Territorial Courts",
        governing_authority="U.S. DOJ / FBI IC3 · State Attorneys General · Local Police Precincts",
        subnational_note="FRE 901/902(13)-(14) federal self-authentication standards parallel State Uniform Electronic Transactions Act (UETA) rules across all 50 states & DC.",
    ),
    "GB": JurisdictionProfile(
        code="GB",
        country_name="United Kingdom",
        region="Europe",
        legal_framework_short="Civil Evidence Act 1995 · PACE",
        certificate_title="DIGITAL CONTINUITY & INTEGRITY CERTIFICATE",
        certificate_subtitle="UK Civil Evidence Act 1995 · PACE Code of Practice · UK GDPR",
        admissibility_clause=(
            "Documents cryptographic acquisition and unbroken chain-of-custody continuity in "
            "alignment with the UK Civil Evidence Act 1995, Police and Criminal Evidence Act (PACE) "
            "digital continuity standards, and NPCC/ACPO Good Practice Guide for Digital Evidence."
        ),
        privacy_notice="UK GDPR Art. 5/32 data minimization & PII redaction active.",
        default_currency="GBP",
        default_timezone="Europe/London",
        default_language="en",
        emergency_number="999",
        emergency_contacts=(
            EmergencyContact("UK Emergency Services", "999", "tel:999", "Immediate Police / Emergency response in the UK (or 112).", "emergency", ("24/7", "Emergency")),
            EmergencyContact("Action Fraud (UK Cyber & Fraud)", "0300 123 2040", "tel:03001232040", "National fraud and cybercrime reporting centre.", "cyber", ("Fraud", "Cybercrime")),
            EmergencyContact("NSPCC Helpline", "0808 800 5000", "tel:08088005000", "Child protection support and reporting helpline.", "child", ("Child Safety", "Free")),
            EmergencyContact("Childline UK", "0800 1111", "tel:08001111", "Free 24/7 confidential helpline for children and young people.", "child", ("24/7", "Youth")),
        ),
        official_portals=(
            {"name": "Action Fraud UK", "url": "https://www.actionfraud.police.uk", "desc": "National Fraud & Cyber Crime Reporting"},
            {"name": "CEOP Safety Centre", "url": "https://www.ceop.police.uk/Safety-Centre", "desc": "Child Exploitation and Online Protection"},
            {"name": "Report Harmful Content", "url": "https://reportharmfulcontent.com", "desc": "UK Safer Internet Centre reporting"},
        ),
        constituency_level="UK Devolved Jurisdictions (England & Wales, Scotland, Northern Ireland)",
        governing_authority="Crown Prosecution Service (CPS) · NCA / Action Fraud · Information Commissioner's Office (ICO)",
        subnational_note="Supports England & Wales Civil Evidence Act 1995, Scots Law corroboration continuity, and NI digital continuity standards.",
    ),
    "IN": JurisdictionProfile(
        code="IN",
        country_name="India",
        region="South Asia",
        legal_framework_short="BSA 2023 §63(4) · IT Act §65B",
        certificate_title="CERTIFICATE UNDER SECTION 63(4)",
        certificate_subtitle="Bharatiya Sakshya Adhiniyam (BSA), 2023 · IT Act 2000",
        admissibility_clause=(
            "Certificate of electronic record integrity under Section 63(4) of the Bharatiya Sakshya "
            "Adhiniyam, 2023 (succeeding Section 65B of the Indian Evidence Act, 1872). Attests "
            "solely to cryptographic SHA-256 integrity from point of sealing."
        ),
        privacy_notice="DPDP Act 2023 aligned: PII redacted before external AI triage.",
        default_currency="INR",
        default_timezone="Asia/Kolkata",
        default_language="en",
        emergency_number="112",
        emergency_contacts=(
            EmergencyContact("National Emergency Number", "112", "tel:112", "All-in-one India emergency response.", "emergency", ("24/7", "Emergency")),
            EmergencyContact("Childline India", "1098", "tel:1098", "24/7 toll-free helpline for children in need of care and protection.", "child", ("24/7", "Toll-Free", "POCSO")),
            EmergencyContact("National Cyber Crime Helpline", "1930", "tel:1930", "Financial cyber fraud and digital harassment helpline.", "cyber", ("Cybercrime", "Financial Fraud")),
            EmergencyContact("NALSA Free Legal Aid", "15100", "tel:15100", "National Legal Services Authority free legal assistance.", "legal", ("Legal Aid", "Free")),
        ),
        official_portals=(
            {"name": "National Cyber Crime Portal", "url": "https://cybercrime.gov.in", "desc": "Ministry of Home Affairs cyber complaint portal"},
            {"name": "NCPCR POCSO e-Box", "url": "https://ncpcr.gov.in/page/pocso-e-box.html", "desc": "Confidential child protection complaint box"},
            {"name": "NALSA Legal Aid", "url": "https://nalsa.gov.in", "desc": "National Legal Services Authority"},
        ),
        constituency_level="Union & 28 States / 8 Union Territories (High Courts & District Courts)",
        governing_authority="Ministry of Home Affairs (I4C) · State Cyber Crime Cells · CERT-In",
        subnational_note="BSA 2023 §63(4) electronic record certification applies uniformly across all Indian state police jurisdictions and district courts.",
    ),
    "EU": JurisdictionProfile(
        code="EU",
        country_name="European Union (eIDAS / GDPR)",
        region="Europe",
        legal_framework_short="eIDAS Reg. 910/2014 · GDPR",
        certificate_title="eIDAS ELECTRONIC TIMESTAMP & INTEGRITY ATTESTATION",
        certificate_subtitle="Regulation (EU) No 910/2014 (eIDAS) · GDPR Art. 5 & Art. 32",
        admissibility_clause=(
            "Issued in conformity with Regulation (EU) No 910/2014 (eIDAS) electronic timestamp "
            "integrity principles and GDPR Articles 5(1)(c) and 32 data-minimization and security "
            "requirements. Independent RFC 3161 time-stamping recorded where available."
        ),
        privacy_notice="GDPR Art. 5/32: PII scrubbed before external AI inference; zero-storage option available.",
        default_currency="EUR",
        default_timezone="Europe/Berlin",
        default_language="en",
        emergency_number="112",
        emergency_contacts=(
            EmergencyContact("EU-Wide Emergency Number", "112", "tel:112", "Free emergency response across all EU/EEA member states.", "emergency", ("24/7", "EU-Wide")),
            EmergencyContact("EU Missing Children Hotline", "116000", "tel:116000", "Harmonised European hotline for missing and endangered children.", "child", ("24/7", "EU-Wide", "Child Safety")),
            EmergencyContact("Child Helpline (EU Harmonised)", "116111", "tel:116111", "Harmonised European helpline for children and young people.", "child", ("EU-Wide", "Youth")),
            EmergencyContact("Europol Cybercrime Guidance", "europol.europa.eu", "https://www.europol.europa.eu/report-a-crime", "Report cybercrime to your national EU police portal.", "cyber", ("Cybercrime", "Official")),
        ),
        official_portals=(
            {"name": "Europol Report a Crime", "url": "https://www.europol.europa.eu/report-a-crime", "desc": "Directory of national EU police cyber reporting portals"},
            {"name": "INHOPE Hotlines", "url": "https://www.inhope.org", "desc": "Global/EU network for reporting illegal online content"},
            {"name": "European Consumer Centres", "url": "https://commission.europa.eu/live-work-travel-eu/consumer-rights-and-complaints_en", "desc": "Cross-border EU consumer & marketplace disputes"},
        ),
        constituency_level="EU Supranational (eIDAS / GDPR) + 27 Member State Courts",
        governing_authority="European Data Protection Board (EDPB) · Europol EC3 · National Police & DPAs",
        subnational_note="Directly binding across all 27 EU Member States and regional/municipal court constituencies.",
    ),
    "AU": JurisdictionProfile(
        code="AU",
        country_name="Australia",
        region="Oceania",
        legal_framework_short="Evidence Act 1995 §146 · Privacy Act",
        certificate_title="ELECTRONIC EVIDENCE INTEGRITY CERTIFICATE",
        certificate_subtitle="Australian Evidence Act 1995 (Cth) §146 · eSafety Commissioner Aligned",
        admissibility_clause=(
            "Supports reliability of evidence produced by a machine or electronic device under "
            "Section 146 of the Evidence Act 1995 (Cth) via deterministic SHA-256 sealing."
        ),
        privacy_notice="Australian Privacy Principles (APP) aligned PII minimization.",
        default_currency="AUD",
        default_timezone="Australia/Sydney",
        default_language="en",
        emergency_number="000",
        emergency_contacts=(
            EmergencyContact("Australian Emergency (Triple Zero)", "000", "tel:000", "Police, Fire, and Ambulance emergencies across Australia.", "emergency", ("24/7", "Emergency")),
            EmergencyContact("ReportCyber (ACSC)", "cyber.gov.au", "https://www.cyber.gov.au/report-and-recover/report", "Australian Cyber Security Centre official reporting.", "cyber", ("Cybercrime", "Scams")),
            EmergencyContact("Kids Helpline Australia", "1800 55 1800", "tel:1800551800", "24/7 free counselling for young people.", "child", ("24/7", "Youth")),
            EmergencyContact("eSafety Commissioner", "esafety.gov.au", "https://www.esafety.gov.au/report", "Report cyberbullying, image-based abuse, and illegal content.", "child", ("Online Safety",)),
        ),
        official_portals=(
            {"name": "eSafety Commissioner", "url": "https://www.esafety.gov.au/report", "desc": "Online abuse & safety reporting"},
            {"name": "ACSC ReportCyber", "url": "https://www.cyber.gov.au/report-and-recover/report", "desc": "Official cybercrime & scam reporting"},
            {"name": "Scamwatch (ACCC)", "url": "https://www.scamwatch.gov.au", "desc": "Consumer & financial scam reporting"},
        ),
    ),
    "CA": JurisdictionProfile(
        code="CA",
        country_name="Canada",
        region="North America",
        legal_framework_short="Canada Evidence Act §31.1–31.8",
        certificate_title="ELECTRONIC DOCUMENT INTEGRITY ATTESTATION",
        certificate_subtitle="Canada Evidence Act Sections 31.1 – 31.8 · PIPEDA Aligned",
        admissibility_clause=(
            "Attests to system integrity and unaltered SHA-256 cryptographic hashes in support "
            "of electronic document authentication under Sections 31.1–31.8 of the Canada Evidence Act."
        ),
        privacy_notice="PIPEDA aligned: PII redacted before assistive AI processing.",
        default_currency="CAD",
        default_timezone="America/Toronto",
        default_language="en",
        emergency_number="911",
        emergency_contacts=(
            EmergencyContact("Emergency Services", "911", "tel:911", "Immediate police and emergency dispatch in Canada.", "emergency", ("24/7", "Emergency")),
            EmergencyContact("Canadian Anti-Fraud Centre", "1-888-495-8501", "tel:18884958501", "RCMP & Competition Bureau national fraud reporting.", "cyber", ("Fraud", "Scams")),
            EmergencyContact("Cybertip.ca", "cybertip.ca", "https://www.cybertip.ca", "Canada's national tipline for reporting online exploitation.", "child", ("Child Safety",)),
            EmergencyContact("Kids Help Phone", "1-800-668-6868", "tel:18006686868", "24/7 confidential youth support across Canada.", "child", ("24/7", "Youth")),
        ),
        official_portals=(
            {"name": "Canadian Anti-Fraud Centre", "url": "https://antifraudcentre-centreantifraude.ca", "desc": "Report scams and cyber fraud"},
            {"name": "Cybertip.ca", "url": "https://www.cybertip.ca", "desc": "Canadian Centre for Child Protection"},
        ),
    ),
    "MY": JurisdictionProfile(
        code="MY",
        country_name="Malaysia",
        region="ASEAN / Asia-Pacific",
        legal_framework_short="Evidence Act 1950 §90A · PDPA",
        certificate_title="COMPUTER-PRODUCED DOCUMENT INTEGRITY CERTIFICATE",
        certificate_subtitle="Malaysian Evidence Act 1950 Section 90A · PDPA 2010",
        admissibility_clause=(
            "Supports authentication of documents produced by a computer in its ordinary use "
            "under Section 90A of the Malaysian Evidence Act 1950."
        ),
        privacy_notice="Malaysia PDPA 2010 aligned PII minimization.",
        default_currency="MYR",
        default_timezone="Asia/Kuala_Lumpur",
        default_language="ms",
        emergency_number="999",
        emergency_contacts=(
            EmergencyContact("Malaysia Emergency Response (MERS)", "999", "tel:999", "Police, Ambulance & Emergency services.", "emergency", ("24/7", "Emergency")),
            EmergencyContact("National Scam Response Centre (NSRC)", "997", "tel:997", "Immediate reporting for online financial scams.", "cyber", ("Anti-Scam", "Financial Fraud")),
            EmergencyContact("Talian Kasih", "15999", "tel:15999", "24/7 child protection and welfare helpline.", "child", ("24/7", "Child Safety")),
        ),
        official_portals=(
            {"name": "PDRM CyberCrime / CCID", "url": "https://semakmule.rmp.gov.my", "desc": "Royal Malaysia Police commercial crime portal"},
            {"name": "Cyber999 (CyberSecurity Malaysia)", "url": "https://www.mycert.org.my", "desc": "National cyber incident reporting"},
        ),
    ),
    "JP": JurisdictionProfile(
        code="JP",
        country_name="Japan",
        region="East Asia",
        legal_framework_short="Act on Electronic Signatures · APPI",
        certificate_title="DIGITAL EVIDENCE INTEGRITY & TIMESTAMP RECORD",
        certificate_subtitle="Japan Code of Civil Procedure · Electronic Signatures Act · APPI",
        admissibility_clause=(
            "Provides deterministic SHA-256 integrity verification and RFC 3161 timestamping "
            "in support of evidentiary authenticity under Japanese civil and criminal procedure."
        ),
        privacy_notice="Japan APPI aligned PII redaction active.",
        default_currency="JPY",
        default_timezone="Asia/Tokyo",
        default_language="en",
        emergency_number="110",
        emergency_contacts=(
            EmergencyContact("Police Emergency", "110", "tel:110", "National Police Agency emergency dispatch.", "emergency", ("24/7", "Police")),
            EmergencyContact("Cybercrime Consultation (#9110)", "#9110", "tel:9110", "Police consultation and cybercrime helpline.", "cyber", ("Cybercrime",)),
            EmergencyContact("Child Guidance Consultation (189)", "189", "tel:189", "24/7 toll-free child safety helpline.", "child", ("24/7", "Child Safety")),
        ),
        official_portals=(
            {"name": "NPA Cybercrime Portal", "url": "https://www.npa.go.jp/bureau/cyber/index.html", "desc": "National Police Agency Cyber Affairs Bureau"},
            {"name": "Internet Hotline Center Japan", "url": "https://www.internethotline.jp", "desc": "Report illegal and harmful online content"},
        ),
    ),
    "AE": JurisdictionProfile(
        code="AE",
        country_name="United Arab Emirates",
        region="Middle East",
        legal_framework_short="UAE Federal Decree-Law No. 46/2021",
        certificate_title="ELECTRONIC TRANSACTION & EVIDENCE INTEGRITY CERTIFICATE",
        certificate_subtitle="UAE Federal Decree-Law No. 46/2021 & Cybercrime Law No. 34/2021",
        admissibility_clause=(
            "Preserves deterministic SHA-256 cryptographic hashes and immutable custody logs "
            "aligned with UAE Federal Decree-Law No. 46 of 2021 on Electronic Transactions and Trust Services."
        ),
        privacy_notice="UAE Personal Data Protection Law (PDPL) PII minimization active.",
        default_currency="AED",
        default_timezone="Asia/Dubai",
        default_language="en",
        emergency_number="999",
        emergency_contacts=(
            EmergencyContact("UAE Police Emergency", "999", "tel:999", "Immediate police assistance across the UAE.", "emergency", ("24/7", "Police")),
            EmergencyContact("Dubai Police eCrime", "901", "tel:901", "Cybercrime & online fraud reporting.", "cyber", ("Cybercrime",)),
            EmergencyContact("Child Protection Helpline (MOI)", "116111", "tel:116111", "Ministry of Interior Child Protection Centre.", "child", ("Child Safety",)),
        ),
        official_portals=(
            {"name": "Dubai Police eCrime", "url": "https://www.ecrime.ae", "desc": "Official UAE cybercrime reporting portal"},
            {"name": "Abu Dhabi Police Aman", "url": "https://www.adpolice.gov.ae", "desc": "Confidential community safety reporting"},
        ),
    ),
    "GLOBAL": JurisdictionProfile(
        code="GLOBAL",
        country_name="International / Any Jurisdiction",
        region="Global",
        legal_framework_short="ISO/IEC 27037:2012 · UNCITRAL",
        certificate_title="INTERNATIONAL DIGITAL EVIDENCE INTEGRITY CERTIFICATE",
        certificate_subtitle="ISO/IEC 27037:2012 · UNCITRAL Model Law on Electronic Commerce · RFC 3161",
        admissibility_clause=(
            "Prepared in conformity with ISO/IEC 27037:2012 (Guidelines for identification, "
            "collection, acquisition and preservation of digital evidence) and UNCITRAL Model Law "
            "electronic integrity principles. Attests solely to SHA-256 cryptographic integrity."
        ),
        privacy_notice="Global privacy-by-design: PII scrubbed before AI triage; zero-storage mode available.",
        default_currency="USD",
        default_timezone="UTC",
        default_language="en",
        emergency_number="112",
        emergency_contacts=(
            EmergencyContact("International Emergency Standard", "112", "tel:112", "Standard emergency number on GSM mobile networks worldwide (or local 911/999/000).", "emergency", ("24/7", "Global")),
            EmergencyContact("Child Helpline International", "childhelplineinternational.org", "https://www.childhelplineinternational.org/child-helplines/child-helpline-network/", "Find verified national child helplines in 140+ countries.", "child", ("Global", "140+ Countries")),
            EmergencyContact("ICMEC / INHOPE Global Reporting", "inhope.org", "https://www.inhope.org", "Global network of hotlines to report unlawful online material.", "child", ("Global", "Zero-Storage")),
            EmergencyContact("econsumer.gov (Cross-Border Scams)", "econsumer.gov", "https://www.econsumer.gov", "ICPEN international cross-border fraud & marketplace dispute reporting.", "cyber", ("Cross-Border", "Scams")),
        ),
        official_portals=(
            {"name": "INTERPOL Cybercrime", "url": "https://www.interpol.int/Crimes/Cybercrime", "desc": "International cybercrime cooperation directory"},
            {"name": "Child Helpline International", "url": "https://www.childhelplineinternational.org", "desc": "Global directory of national child protection helplines"},
            {"name": "econsumer.gov", "url": "https://www.econsumer.gov", "desc": "International cross-border fraud reporting"},
        ),
    ),
}

# All 27 EU member states automatically receive EU eIDAS/GDPR legal framework + local currency/language/TZ
EU_MEMBER_STATES: dict[str, tuple[str, str, str, str]] = {
    "AT": ("Austria", "EUR", "Europe/Vienna", "en"),
    "BE": ("Belgium", "EUR", "Europe/Brussels", "en"),
    "BG": ("Bulgaria", "BGN", "Europe/Sofia", "en"),
    "HR": ("Croatia", "EUR", "Europe/Zagreb", "en"),
    "CY": ("Cyprus", "EUR", "Asia/Nicosia", "en"),
    "CZ": ("Czechia", "CZK", "Europe/Prague", "en"),
    "DK": ("Denmark", "DKK", "Europe/Copenhagen", "en"),
    "EE": ("Estonia", "EUR", "Europe/Tallinn", "en"),
    "FI": ("Finland", "EUR", "Europe/Helsinki", "en"),
    "FR": ("France", "EUR", "Europe/Paris", "en"),
    "DE": ("Germany", "EUR", "Europe/Berlin", "en"),
    "GR": ("Greece", "EUR", "Europe/Athens", "en"),
    "HU": ("Hungary", "HUF", "Europe/Budapest", "en"),
    "IE": ("Ireland", "EUR", "Europe/Dublin", "en"),
    "IT": ("Italy", "EUR", "Europe/Rome", "en"),
    "LV": ("Latvia", "EUR", "Europe/Riga", "en"),
    "LT": ("Lithuania", "EUR", "Europe/Vilnius", "en"),
    "LU": ("Luxembourg", "EUR", "Europe/Luxembourg", "en"),
    "MT": ("Malta", "EUR", "Europe/Malta", "en"),
    "NL": ("Netherlands", "EUR", "Europe/Amsterdam", "en"),
    "PL": ("Poland", "PLN", "Europe/Warsaw", "en"),
    "PT": ("Portugal", "EUR", "Europe/Lisbon", "en"),
    "RO": ("Romania", "RON", "Europe/Bucharest", "en"),
    "SK": ("Slovakia", "EUR", "Europe/Bratislava", "en"),
    "SI": ("Slovenia", "EUR", "Europe/Ljubljana", "en"),
    "ES": ("Spain", "EUR", "Europe/Madrid", "es"),
    "SE": ("Sweden", "SEK", "Europe/Stockholm", "en"),
}

# Comprehensive worldwide ISO 3166-1 alpha-2 directory:
# code -> (country_name, region, currency, timezone, emergency_number, default_lang)
WORLD_COUNTRIES: dict[str, tuple[str, str, str, str, str, str]] = {
    "AF": ("Afghanistan", "South Asia", "AFN", "Asia/Kabul", "119", "en"),
    "AL": ("Albania", "Europe", "ALL", "Europe/Tirane", "112", "en"),
    "DZ": ("Algeria", "Africa", "DZD", "Africa/Algiers", "17", "en"),
    "AD": ("Andorra", "Europe", "EUR", "Europe/Andorra", "112", "en"),
    "AO": ("Angola", "Africa", "AOA", "Africa/Luanda", "113", "en"),
    "AG": ("Antigua and Barbuda", "Caribbean", "XCD", "America/Antigua", "911", "en"),
    "AR": ("Argentina", "Latin America", "ARS", "America/Argentina/Buenos_Aires", "911", "es"),
    "AM": ("Armenia", "Eurasia", "AMD", "Asia/Yerevan", "102", "en"),
    "AZ": ("Azerbaijan", "Eurasia", "AZN", "Asia/Baku", "102", "en"),
    "BS": ("Bahamas", "Caribbean", "BSD", "America/Nassau", "911", "en"),
    "BH": ("Bahrain", "Middle East", "BHD", "Asia/Bahrain", "999", "en"),
    "BD": ("Bangladesh", "South Asia", "BDT", "Asia/Dhaka", "999", "en"),
    "BB": ("Barbados", "Caribbean", "BBD", "America/Barbados", "211", "en"),
    "BY": ("Belarus", "Europe", "BYN", "Europe/Minsk", "102", "en"),
    "BZ": ("Belize", "Latin America", "BZD", "America/Belize", "911", "en"),
    "BJ": ("Benin", "Africa", "XOF", "Africa/Porto-Novo", "117", "en"),
    "BT": ("Bhutan", "South Asia", "BTN", "Asia/Thimphu", "113", "en"),
    "BO": ("Bolivia", "Latin America", "BOB", "America/La_Paz", "110", "es"),
    "BA": ("Bosnia and Herzegovina", "Europe", "BAM", "Europe/Sarajevo", "122", "en"),
    "BW": ("Botswana", "Africa", "BWP", "Africa/Gaborone", "999", "en"),
    "BR": ("Brazil", "Latin America", "BRL", "America/Sao_Paulo", "190", "en"),
    "BN": ("Brunei", "ASEAN / Asia-Pacific", "BND", "Asia/Brunei", "993", "ms"),
    "BF": ("Burkina Faso", "Africa", "XOF", "Africa/Ouagadougou", "17", "en"),
    "BI": ("Burundi", "Africa", "BIF", "Africa/Bujumbura", "117", "en"),
    "CV": ("Cabo Verde", "Africa", "CVE", "Atlantic/Cape_Verde", "132", "en"),
    "KH": ("Cambodia", "ASEAN / Asia-Pacific", "KHR", "Asia/Phnom_Penh", "117", "en"),
    "CM": ("Cameroon", "Africa", "XAF", "Africa/Douala", "117", "en"),
    "CF": ("Central African Republic", "Africa", "XAF", "Africa/Bangui", "117", "en"),
    "TD": ("Chad", "Africa", "XAF", "Africa/Ndjamena", "17", "en"),
    "CL": ("Chile", "Latin America", "CLP", "America/Santiago", "133", "es"),
    "CN": ("China", "East Asia", "CNY", "Asia/Shanghai", "110", "zh"),
    "CO": ("Colombia", "Latin America", "COP", "America/Bogota", "123", "es"),
    "KM": ("Comoros", "Africa", "KMF", "Indian/Comoro", "17", "en"),
    "CG": ("Congo", "Africa", "XAF", "Africa/Brazzaville", "117", "en"),
    "CD": ("Congo (DRC)", "Africa", "CDF", "Africa/Kinshasa", "112", "en"),
    "CR": ("Costa Rica", "Latin America", "CRC", "America/Costa_Rica", "911", "es"),
    "CI": ("Cote d'Ivoire", "Africa", "XOF", "Africa/Abidjan", "110", "en"),
    "CU": ("Cuba", "Caribbean", "CUP", "America/Havana", "106", "es"),
    "DJ": ("Djibouti", "Africa", "DJF", "Africa/Djibouti", "17", "en"),
    "DM": ("Dominica", "Caribbean", "XCD", "America/Dominica", "999", "en"),
    "DO": ("Dominican Republic", "Caribbean", "DOP", "America/Santo_Domingo", "911", "es"),
    "EC": ("Ecuador", "Latin America", "USD", "America/Guayaquil", "911", "es"),
    "EG": ("Egypt", "Middle East & Africa", "EGP", "Africa/Cairo", "122", "en"),
    "SV": ("El Salvador", "Latin America", "USD", "America/El_Salvador", "911", "es"),
    "GQ": ("Equatorial Guinea", "Africa", "XAF", "Africa/Malabo", "114", "es"),
    "ER": ("Eritrea", "Africa", "ERN", "Africa/Asmara", "113", "en"),
    "SZ": ("Eswatini", "Africa", "SZL", "Africa/Mbabane", "999", "en"),
    "ET": ("Ethiopia", "Africa", "ETB", "Africa/Addis_Ababa", "991", "en"),
    "FJ": ("Fiji", "Oceania", "FJD", "Pacific/Fiji", "911", "en"),
    "GA": ("Gabon", "Africa", "XAF", "Africa/Libreville", "1730", "en"),
    "GM": ("Gambia", "Africa", "GMD", "Africa/Banjul", "117", "en"),
    "GE": ("Georgia", "Eurasia", "GEL", "Asia/Tbilisi", "112", "en"),
    "GH": ("Ghana", "Africa", "GHS", "Africa/Accra", "191", "en"),
    "GD": ("Grenada", "Caribbean", "XCD", "America/Grenada", "911", "en"),
    "GT": ("Guatemala", "Latin America", "GTQ", "America/Guatemala", "110", "es"),
    "GN": ("Guinea", "Africa", "GNF", "Africa/Conakry", "117", "en"),
    "GW": ("Guinea-Bissau", "Africa", "XOF", "Africa/Bissau", "117", "en"),
    "GY": ("Guyana", "Latin America", "GYD", "America/Guyana", "911", "en"),
    "HT": ("Haiti", "Caribbean", "HTG", "America/Port-au-Prince", "114", "en"),
    "HN": ("Honduras", "Latin America", "HNL", "America/Tegucigalpa", "911", "es"),
    "HK": ("Hong Kong", "East Asia", "HKD", "Asia/Hong_Kong", "999", "zh"),
    "IS": ("Iceland", "Europe (EEA)", "ISK", "Atlantic/Reykjavik", "112", "en"),
    "ID": ("Indonesia", "ASEAN / Asia-Pacific", "IDR", "Asia/Jakarta", "110", "en"),
    "IR": ("Iran", "Middle East", "IRR", "Asia/Tehran", "110", "en"),
    "IQ": ("Iraq", "Middle East", "IQD", "Asia/Baghdad", "104", "en"),
    "IL": ("Israel", "Middle East", "ILS", "Asia/Jerusalem", "100", "en"),
    "JM": ("Jamaica", "Caribbean", "JMD", "America/Jamaica", "119", "en"),
    "JO": ("Jordan", "Middle East", "JOD", "Asia/Amman", "911", "en"),
    "KZ": ("Kazakhstan", "Central Asia", "KZT", "Asia/Almaty", "102", "en"),
    "KE": ("Kenya", "Africa", "KES", "Africa/Nairobi", "999", "en"),
    "KI": ("Kiribati", "Oceania", "AUD", "Pacific/Tarawa", "992", "en"),
    "KR": ("South Korea", "East Asia", "KRW", "Asia/Seoul", "112", "en"),
    "KW": ("Kuwait", "Middle East", "KWD", "Asia/Kuwait", "112", "en"),
    "KG": ("Kyrgyzstan", "Central Asia", "KGS", "Asia/Bishkek", "102", "en"),
    "LA": ("Laos", "ASEAN / Asia-Pacific", "LAK", "Asia/Vientiane", "1191", "en"),
    "LB": ("Lebanon", "Middle East", "LBP", "Asia/Beirut", "112", "en"),
    "LS": ("Lesotho", "Africa", "LSL", "Africa/Maseru", "123", "en"),
    "LR": ("Liberia", "Africa", "LRD", "Africa/Monrovia", "911", "en"),
    "LY": ("Libya", "Africa", "LYD", "Africa/Tripoli", "1515", "en"),
    "LI": ("Liechtenstein", "Europe (EEA)", "CHF", "Europe/Vaduz", "117", "en"),
    "MO": ("Macau", "East Asia", "MOP", "Asia/Macau", "999", "zh"),
    "MG": ("Madagascar", "Africa", "MGA", "Indian/Antananarivo", "117", "en"),
    "MW": ("Malawi", "Africa", "MWK", "Africa/Blantyre", "997", "en"),
    "MV": ("Maldives", "South Asia", "MVR", "Indian/Maldives", "119", "en"),
    "ML": ("Mali", "Africa", "XOF", "Africa/Bamako", "17", "en"),
    "MH": ("Marshall Islands", "Oceania", "USD", "Pacific/Majuro", "911", "en"),
    "MR": ("Mauritania", "Africa", "MRU", "Africa/Nouakchott", "117", "en"),
    "MU": ("Mauritius", "Africa", "MUR", "Indian/Mauritius", "999", "en"),
    "MX": ("Mexico", "Latin America", "MXN", "America/Mexico_City", "911", "es"),
    "FM": ("Micronesia", "Oceania", "USD", "Pacific/Pohnpei", "911", "en"),
    "MD": ("Moldova", "Europe", "MDL", "Europe/Chisinau", "112", "en"),
    "MC": ("Monaco", "Europe", "EUR", "Europe/Monaco", "112", "en"),
    "MN": ("Mongolia", "East Asia", "MNT", "Asia/Ulaanbaatar", "102", "en"),
    "ME": ("Montenegro", "Europe", "EUR", "Europe/Podgorica", "112", "en"),
    "MA": ("Morocco", "Africa", "MAD", "Africa/Casablanca", "19", "en"),
    "MZ": ("Mozambique", "Africa", "MZN", "Africa/Maputo", "119", "en"),
    "MM": ("Myanmar", "ASEAN / Asia-Pacific", "MMK", "Asia/Yangon", "199", "en"),
    "NA": ("Namibia", "Africa", "NAD", "Africa/Windhoek", "10111", "en"),
    "NR": ("Nauru", "Oceania", "AUD", "Pacific/Nauru", "110", "en"),
    "NP": ("Nepal", "South Asia", "NPR", "Asia/Kathmandu", "100", "en"),
    "NZ": ("New Zealand", "Oceania", "NZD", "Pacific/Auckland", "111", "en"),
    "NI": ("Nicaragua", "Latin America", "NIO", "America/Managua", "118", "es"),
    "NE": ("Niger", "Africa", "XOF", "Africa/Niamey", "17", "en"),
    "NG": ("Nigeria", "Africa", "NGN", "Africa/Lagos", "112", "en"),
    "MK": ("North Macedonia", "Europe", "MKD", "Europe/Skopje", "112", "en"),
    "NO": ("Norway", "Europe (EEA)", "NOK", "Europe/Oslo", "112", "en"),
    "OM": ("Oman", "Middle East", "OMR", "Asia/Muscat", "9999", "en"),
    "PK": ("Pakistan", "South Asia", "PKR", "Asia/Karachi", "15", "en"),
    "PW": ("Palau", "Oceania", "USD", "Pacific/Palau", "911", "en"),
    "PS": ("Palestine", "Middle East", "ILS", "Asia/Hebron", "100", "en"),
    "PA": ("Panama", "Latin America", "PAB", "America/Panama", "911", "es"),
    "PG": ("Papua New Guinea", "Oceania", "PGK", "Pacific/Port_Moresby", "112", "en"),
    "PY": ("Paraguay", "Latin America", "PYG", "America/Asuncion", "911", "es"),
    "PE": ("Peru", "Latin America", "PEN", "America/Lima", "105", "es"),
    "PH": ("Philippines", "ASEAN / Asia-Pacific", "PHP", "Asia/Manila", "911", "en"),
    "QA": ("Qatar", "Middle East", "QAR", "Asia/Qatar", "999", "en"),
    "RU": ("Russia", "Eurasia", "RUB", "Europe/Moscow", "112", "en"),
    "RW": ("Rwanda", "Africa", "RWF", "Africa/Kigali", "112", "en"),
    "KN": ("Saint Kitts and Nevis", "Caribbean", "XCD", "America/St_Kitts", "911", "en"),
    "LC": ("Saint Lucia", "Caribbean", "XCD", "America/St_Lucia", "911", "en"),
    "VC": ("Saint Vincent and the Grenadines", "Caribbean", "XCD", "America/St_Vincent", "911", "en"),
    "WS": ("Samoa", "Oceania", "WST", "Pacific/Apia", "911", "en"),
    "SM": ("San Marino", "Europe", "EUR", "Europe/San_Marino", "112", "en"),
    "ST": ("Sao Tome and Principe", "Africa", "STN", "Africa/Sao_Tome", "112", "en"),
    "SA": ("Saudi Arabia", "Middle East", "SAR", "Asia/Riyadh", "999", "en"),
    "SN": ("Senegal", "Africa", "XOF", "Africa/Dakar", "17", "en"),
    "RS": ("Serbia", "Europe", "RSD", "Europe/Belgrade", "192", "en"),
    "SC": ("Seychelles", "Africa", "SCR", "Indian/Mahe", "999", "en"),
    "SL": ("Sierra Leone", "Africa", "SLE", "Africa/Freetown", "999", "en"),
    "SB": ("Solomon Islands", "Oceania", "SBD", "Pacific/Guadalcanal", "999", "en"),
    "SO": ("Somalia", "Africa", "SOS", "Africa/Mogadishu", "888", "en"),
    "ZA": ("South Africa", "Africa", "ZAR", "Africa/Johannesburg", "10111", "en"),
    "SS": ("South Sudan", "Africa", "SSP", "Africa/Juba", "999", "en"),
    "LK": ("Sri Lanka", "South Asia", "LKR", "Asia/Colombo", "119", "ta"),
    "SD": ("Sudan", "Africa", "SDG", "Africa/Khartoum", "999", "en"),
    "SR": ("Suriname", "Latin America", "SRD", "America/Paramaribo", "115", "en"),
    "CH": ("Switzerland", "Europe", "CHF", "Europe/Zurich", "117", "en"),
    "SY": ("Syria", "Middle East", "SYP", "Asia/Damascus", "112", "en"),
    "TW": ("Taiwan", "East Asia", "TWD", "Asia/Taipei", "110", "zh"),
    "TJ": ("Tajikistan", "Central Asia", "TJS", "Asia/Dushanbe", "102", "en"),
    "TZ": ("Tanzania", "Africa", "TZS", "Africa/Dar_es_Salaam", "112", "en"),
    "TH": ("Thailand", "ASEAN / Asia-Pacific", "THB", "Asia/Bangkok", "191", "en"),
    "TL": ("Timor-Leste", "ASEAN / Asia-Pacific", "USD", "Asia/Dili", "112", "en"),
    "TG": ("Togo", "Africa", "XOF", "Africa/Lome", "117", "en"),
    "TO": ("Tonga", "Oceania", "TOP", "Pacific/Tongatapu", "911", "en"),
    "TT": ("Trinidad and Tobago", "Caribbean", "TTD", "America/Port_of_Spain", "999", "en"),
    "TN": ("Tunisia", "Africa", "TND", "Africa/Tunis", "197", "en"),
    "TR": ("Turkey", "Europe & Middle East", "TRY", "Europe/Istanbul", "112", "en"),
    "TM": ("Turkmenistan", "Central Asia", "TMT", "Asia/Ashgabat", "102", "en"),
    "TV": ("Tuvalu", "Oceania", "AUD", "Pacific/Funafuti", "911", "en"),
    "UG": ("Uganda", "Africa", "UGX", "Africa/Kampala", "999", "en"),
    "UA": ("Ukraine", "Europe", "UAH", "Europe/Kyiv", "112", "en"),
    "UY": ("Uruguay", "Latin America", "UYU", "America/Montevideo", "911", "es"),
    "UZ": ("Uzbekistan", "Central Asia", "UZS", "Asia/Tashkent", "102", "en"),
    "VU": ("Vanuatu", "Oceania", "VUV", "Pacific/Efate", "112", "en"),
    "VA": ("Vatican City", "Europe", "EUR", "Europe/Vatican", "112", "en"),
    "VE": ("Venezuela", "Latin America", "VES", "America/Caracas", "911", "es"),
    "VN": ("Vietnam", "ASEAN / Asia-Pacific", "VND", "Asia/Ho_Chi_Minh", "113", "en"),
    "YE": ("Yemen", "Middle East", "YER", "Asia/Aden", "199", "en"),
    "ZM": ("Zambia", "Africa", "ZMW", "Africa/Lusaka", "999", "en"),
    "ZW": ("Zimbabwe", "Africa", "ZWL", "Africa/Harare", "995", "en"),
}

# Regional legal framework templates for non-curated countries so every country gets
# a jurisdictionally meaningful statutory & international standard profile.
_REGION_LEGAL: dict[str, tuple[str, str, str]] = {
    "ASEAN / Asia-Pacific": (
        "ISO/IEC 27037:2012 · ASEAN Digital Evidence",
        "ISO/IEC 27037:2012 & ASEAN Cross-Border Electronic Evidence Guidelines",
        "Preserves SHA-256 cryptographic hashes, RFC 3161 timestamps, and append-only custody logs "
        "in alignment with national Electronic Evidence laws and ISO/IEC 27037:2012.",
    ),
    "Europe": (
        "Budapest Convention · ISO/IEC 27037",
        "Council of Europe Budapest Convention on Cybercrime & ISO/IEC 27037:2012",
        "Structured to satisfy electronic evidence preservation under the Budapest Convention "
        "(Articles 16–17) and national criminal/civil digital continuity standards.",
    ),
    "Europe (EEA)": (
        "eIDAS / EEA · GDPR · ISO 27037",
        "EEA eIDAS Electronic Timestamping & GDPR Data Protection Principles",
        "Applies EEA eIDAS electronic timestamping and GDPR Art. 5/32 data minimization with "
        "SHA-256 cryptographic continuity.",
    ),
    "Latin America": (
        "UNCITRAL · ISO/IEC 27037:2012",
        "UNCITRAL Model Law on Electronic Commerce & ISO/IEC 27037:2012",
        "Adheres to UNCITRAL functional equivalence for electronic records and ISO/IEC 27037:2012 "
        "chain-of-custody verification.",
    ),
    "Africa": (
        "AU Malabo Convention · ISO 27037",
        "African Union Convention on Cyber Security & Electronic Evidence · ISO/IEC 27037:2012",
        "Preserves deterministic SHA-256 hashes and immutable custody entries aligned with national "
        "Electronic Transactions Acts and ISO/IEC 27037:2012.",
    ),
    "Middle East": (
        "UNCITRAL · Electronic Transactions Law · ISO 27037",
        "National Electronic Transactions & Cybercrime Framework · ISO/IEC 27037:2012",
        "Preserves SHA-256 cryptographic hashes and immutable UTC custody logs aligned with "
        "regional Electronic Transactions frameworks and ISO/IEC 27037:2012.",
    ),
}

# IANA Timezone -> ISO 3166-1 alpha-2 country code (fast built-in lookup + /usr/share/zoneinfo/zone1970.tab if present)
_TZ_TO_COUNTRY: dict[str, str] = {
    "Asia/Singapore": "SG",
    "Asia/Kolkata": "IN",
    "Asia/Calcutta": "IN",
    "Europe/London": "GB",
    "Asia/Kuala_Lumpur": "MY",
    "Asia/Kuching": "MY",
    "Asia/Tokyo": "JP",
    "Asia/Seoul": "KR",
    "Asia/Shanghai": "CN",
    "Asia/Hong_Kong": "HK",
    "Asia/Taipei": "TW",
    "Asia/Dubai": "AE",
    "Asia/Riyadh": "SA",
    "Asia/Jakarta": "ID",
    "Asia/Manila": "PH",
    "Asia/Bangkok": "TH",
    "Asia/Ho_Chi_Minh": "VN",
    "Asia/Colombo": "LK",
    "Asia/Dhaka": "BD",
    "Asia/Karachi": "PK",
    "Australia/Sydney": "AU",
    "Australia/Melbourne": "AU",
    "Australia/Perth": "AU",
    "Australia/Brisbane": "AU",
    "Pacific/Auckland": "NZ",
    "America/New_York": "US",
    "America/Chicago": "US",
    "America/Denver": "US",
    "America/Los_Angeles": "US",
    "America/Phoenix": "US",
    "America/Toronto": "CA",
    "America/Vancouver": "CA",
    "America/Mexico_City": "MX",
    "America/Sao_Paulo": "BR",
    "America/Argentina/Buenos_Aires": "AR",
    "America/Bogota": "CO",
    "America/Santiago": "CL",
    "America/Lima": "PE",
    "Africa/Johannesburg": "ZA",
    "Africa/Lagos": "NG",
    "Africa/Nairobi": "KE",
    "Africa/Cairo": "EG",
    "Europe/Berlin": "DE",
    "Europe/Paris": "FR",
    "Europe/Madrid": "ES",
    "Europe/Rome": "IT",
    "Europe/Amsterdam": "NL",
    "Europe/Brussels": "BE",
    "Europe/Zurich": "CH",
    "Europe/Stockholm": "SE",
    "Europe/Oslo": "NO",
    "Europe/Warsaw": "PL",
    "Europe/Dublin": "IE",
    "Europe/Lisbon": "PT",
    "Europe/Vienna": "AT",
    "Europe/Athens": "GR",
    "Europe/Istanbul": "TR",
}


def _load_zone1970_tab() -> dict[str, str]:
    mapping = dict(_TZ_TO_COUNTRY)
    try:
        with open("/usr/share/zoneinfo/zone1970.tab", "r", encoding="utf-8") as f:
            for line in f:
                if not line or line.startswith("#"):
                    continue
                parts = line.strip().split("\t")
                if len(parts) >= 3:
                    cc = parts[0].split(",")[0].strip().upper()
                    tz = parts[2].strip()
                    if tz and cc and tz not in mapping:
                        mapping[tz] = cc
    except OSError:
        pass
    return mapping


TZ_TO_COUNTRY: dict[str, str] = _load_zone1970_tab()


def _build_eu_member_profile(code: str) -> JurisdictionProfile:
    name, currency, tz, lang = EU_MEMBER_STATES[code]
    eu = CURATED_PROFILES["EU"]
    return JurisdictionProfile(
        code=code,
        country_name=name,
        region="Europe (EU)",
        legal_framework_short=eu.legal_framework_short,
        certificate_title=eu.certificate_title,
        certificate_subtitle=f"{name} · {eu.certificate_subtitle}",
        admissibility_clause=f"[{name} / EU Jurisdiction] {eu.admissibility_clause}",
        privacy_notice=eu.privacy_notice,
        default_currency=currency,
        default_timezone=tz,
        default_language=lang,
        emergency_number="112",
        emergency_contacts=(
            EmergencyContact(f"{name} National / EU Emergency", "112", "tel:112", f"Free emergency police/medical dispatch in {name} and across the EU.", "emergency", ("24/7", "National", "EU-Wide")),
            *eu.emergency_contacts[1:],
        ),
        official_portals=eu.official_portals,
        constituency_level=f"{name} National & Regional Courts (EU Member State)",
        governing_authority=f"{name} National Police / DPA · Europol EC3 · eIDAS Trust Framework",
        subnational_note=f"Applies across all regions and municipal courts in {name} under EU Regulation 910/2014 (eIDAS) & GDPR.",
    )


def _build_world_profile(code: str) -> JurisdictionProfile:
    name, region, currency, tz, emerg, lang = WORLD_COUNTRIES[code]
    short, subtitle, clause = _REGION_LEGAL.get(
        region,
        (
            "ISO/IEC 27037:2012 · UNCITRAL",
            "ISO/IEC 27037:2012 · UNCITRAL Model Law on Electronic Commerce",
            CURATED_PROFILES["GLOBAL"].admissibility_clause,
        ),
    )
    global_prof = CURATED_PROFILES["GLOBAL"]
    return JurisdictionProfile(
        code=code,
        country_name=name,
        region=region,
        legal_framework_short=short,
        certificate_title=f"DIGITAL EVIDENCE INTEGRITY CERTIFICATE ({code})",
        certificate_subtitle=f"{name} · {subtitle}",
        admissibility_clause=f"[{name}] {clause}",
        privacy_notice=global_prof.privacy_notice,
        default_currency=currency,
        default_timezone=tz,
        default_language=lang,
        emergency_number=emerg,
        emergency_contacts=(
            EmergencyContact(
                f"{name} Emergency Police / Dispatch",
                emerg,
                f"tel:{emerg}",
                f"Primary national emergency number for {name}.",
                "emergency",
                ("24/7", "National Emergency"),
            ),
            *global_prof.emergency_contacts[1:],
        ),
        official_portals=global_prof.official_portals,
        constituency_level=f"{name} National, State & Local Courts ({region})",
        governing_authority=f"{name} National Law Enforcement & Judicial Authorities",
        subnational_note=f"Structured for all provincial, state, and local court constituencies in {name} ({short}).",
    )


def get_jurisdiction(code: Optional[str]) -> JurisdictionProfile:
    if not code:
        return CURATED_PROFILES["GLOBAL"]
    norm = code.strip().upper()
    if norm == "UK":
        norm = "GB"
    if norm in CURATED_PROFILES:
        return CURATED_PROFILES[norm]
    if norm in EU_MEMBER_STATES:
        return _build_eu_member_profile(norm)
    if norm in WORLD_COUNTRIES:
        return _build_world_profile(norm)
    return CURATED_PROFILES["GLOBAL"]


def resolve_jurisdiction(
    country: Optional[str] = None,
    timezone: Optional[str] = None,
    locale: Optional[str] = None,
) -> JurisdictionProfile:
    """Resolve user location from explicit country, IANA timezone, or BCP-47 locale."""
    if country and country.strip().upper() != "AUTO":
        return get_jurisdiction(country)

    if timezone:
        tz_clean = timezone.strip()
        if tz_clean in TZ_TO_COUNTRY:
            return get_jurisdiction(TZ_TO_COUNTRY[tz_clean])
        # Fallback match by city suffix or region prefix
        if tz_clean.startswith("America/"):
            return get_jurisdiction("US")
        if tz_clean.startswith("Australia/"):
            return get_jurisdiction("AU")
        if tz_clean.startswith("Europe/"):
            return get_jurisdiction("EU")

    if locale:
        # e.g. "en-SG", "zh_SG", "ms-MY", "en-GB"
        sep = "-" if "-" in locale else ("_" if "_" in locale else None)
        if sep:
            region_part = locale.split(sep)[-1].strip().upper()
            if len(region_part) == 2:
                return get_jurisdiction(region_part)

    return CURATED_PROFILES["GLOBAL"]


def list_jurisdictions() -> list[dict]:
    """Return every supported country/jurisdiction sorted cleanly with featured profiles first."""
    seen: set[str] = set()
    items: list[dict] = []

    featured_order = ["GLOBAL", "SG", "US", "GB", "EU", "IN", "AU", "CA", "MY", "JP", "AE"]
    for code in featured_order:
        p = get_jurisdiction(code)
        seen.add(p.code)
        items.append({
            "code": p.code,
            "country_name": p.country_name,
            "region": p.region,
            "legal_framework_short": p.legal_framework_short,
            "default_currency": p.default_currency,
            "default_timezone": p.default_timezone,
            "emergency_number": p.emergency_number,
            "featured": True,
        })

    remaining_codes = sorted(
        (set(EU_MEMBER_STATES.keys()) | set(WORLD_COUNTRIES.keys())) - seen,
        key=lambda c: get_jurisdiction(c).country_name,
    )
    for code in remaining_codes:
        p = get_jurisdiction(code)
        items.append({
            "code": p.code,
            "country_name": p.country_name,
            "region": p.region,
            "legal_framework_short": p.legal_framework_short,
            "default_currency": p.default_currency,
            "default_timezone": p.default_timezone,
            "emergency_number": p.emergency_number,
            "featured": False,
        })

    return items
