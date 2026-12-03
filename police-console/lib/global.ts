/**
 * Global Utilities for VERITAS Global Police / Investigator Console.
 */
import type { CSSProperties } from "react";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== "undefined"
    ? `http://${window.location.hostname}:47802`
    : "http://localhost:47802");

export const WS_BASE =
  process.env.NEXT_PUBLIC_WS_URL ||
  (typeof window !== "undefined"
    ? `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.hostname}:47802`
    : "ws://localhost:47802");

export interface ModuleVisualMeta {
  label: string;
  color: string;
  bg: string;
  border: string;
  desc: string;
}

export const MODULE_META: Record<string, ModuleVisualMeta> = {
  guard: {
    label: "GUARD",
    color: "#1a3a6b",
    bg: "#EBF2F8",
    border: "#B0CBE0",
    desc: "Child & Vulnerable Safety",
  },
  fair: {
    label: "FAIR",
    color: "#6d28d9",
    bg: "#F3E8FF",
    border: "#D8B4FE",
    desc: "Harassment & Workplace Dispute",
  },
  trace: {
    label: "TRACE",
    color: "#0f766e",
    bg: "#CCFBF1",
    border: "#5EEAD4",
    desc: "Financial Fraud & Multi-Currency FX",
  },
  civic: {
    label: "CIVIC",
    color: "#b45309",
    bg: "#FEF3C7",
    border: "#FCD34D",
    desc: "Marketplace & Rental Escrow",
  },
};

export function getModuleBadgeStyle(moduleName?: string | null): CSSProperties {
  const key = (moduleName || "guard").toLowerCase();
  const meta = MODULE_META[key] || MODULE_META.guard;
  return {
    background: meta.bg,
    color: meta.color,
    border: `1px solid ${meta.border}`,
  };
}

export const MODULE_STAGES: Record<string, string[]> = {
  guard: ["none", "rapport_building", "trust_exclusivity", "dependency", "isolation", "desensitization", "solicitation"],
  fair: ["none", "boundary_testing", "gaslighting", "intimidation", "defamation_claim", "retaliation", "coercion"],
  trace: ["none", "trust_hook", "authority_impersonation", "urgency_pressure", "credential_harvest", "payment_diversion", "extortion_demand"],
  civic: ["none", "listing_representation", "off_platform_move", "deposit_request", "delivery_delay", "evasion_ghosting", "breach_notice"],
};

export function detectViewerTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function formatDualTimestamp(isoString?: string | null, viewerTz?: string): { local: string; utc: string } {
  if (!isoString) return { local: "—", utc: "—" };
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return { local: isoString, utc: isoString };
    const tz = viewerTz || detectViewerTimezone();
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
