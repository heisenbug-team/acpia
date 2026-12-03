"use client";
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
} from "recharts";
import { MODULE_META, MODULE_STAGES, formatDualTimestamp, getModuleBadgeStyle } from "@/lib/global";

interface TimelineMessage {
  sent_at: string;
  stage?: string;
  stage_conf?: number | null;
  source_timezone?: string | null;
  sender: string;
  evidence_span?: string | null;
  language?: string | null;
  language_tags?: string[];
  tamil_share?: number | null;
}

interface TimelineConversation {
  conversation_id?: string;
  module?: string;
  platform?: string;
  source_timezone?: string;
  participants: string[];
  trajectory?: number | null;
  drift_ratio?: number | null;
  code_switch?: {
    slope?: number | null;
    delta?: number | null;
    direction?: string | null;
    windows?: number[];
    confidence?: number | null;
    language_tags?: string[];
  };
  messages: TimelineMessage[];
}

interface ScatterPoint {
  x: number;
  y: number;
  z: number;
  stage: string;
  localTime: string;
  utcTime: string;
  sourceTz: string;
  sender: string;
  span?: string | null;
  language?: string | null;
  languageTags: string[];
  tamil_share?: number | null;
}

export function EscalationTimeline({ conversation }: { conversation: TimelineConversation | null }) {
  if (!conversation || !conversation.messages) {
    return <div className="card">No timeline data available.</div>;
  }

  const mod = (conversation.module || "guard").toLowerCase();
  const modMeta = MODULE_META[mod] || MODULE_META.guard;
  const stages = MODULE_STAGES[mod] || MODULE_STAGES.guard;
  const codeSwitch = conversation.code_switch || {};
  const langTags: string[] = codeSwitch.language_tags || [];
  const rawWindows: number[] = Array.isArray(codeSwitch.windows) ? codeSwitch.windows : [];

  const driftData = rawWindows.map((val, idx) => ({
    window: `W${idx + 1}`,
    sharePct: Math.round(Number(val) * 1000) / 10,
  }));

  const data: ScatterPoint[] = conversation.messages
    .map((m) => {
      const d = new Date(m.sent_at);
      const dual = formatDualTimestamp(m.sent_at);
      const stageIdx = stages.indexOf(m.stage || "none");
      return {
        x: d.getTime(),
        y: stageIdx >= 0 ? stageIdx : 0,
        z: m.stage_conf || 0.5,
        stage: m.stage || "none",
        localTime: dual.local,
        utcTime: dual.utc,
        sourceTz: m.source_timezone || conversation.source_timezone || "UTC",
        sender: m.sender,
        span: m.evidence_span,
        language: m.language,
        languageTags: m.language_tags || [],
        tamil_share: m.tamil_share,
      };
    })
    .filter((d) => d.y > 0);

  const renderCodeSwitchBand = () => (
    <div style={{ marginTop: "20px", paddingTop: "16px", borderTop: "var(--border)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: "0.875rem", color: "var(--primary)" }}>
            🗣️ Code-Switch &amp; Language Drift Across Conversation Windows
          </div>
          <div style={{ fontSize: "0.72rem", color: "var(--gray-600)" }}>
            Non-English / code-mixed share per chronological window (computed from backend drift profile).
          </div>
        </div>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {codeSwitch.direction && (
            <span className="badge badge-gold">
              Direction: {String(codeSwitch.direction).replace(/_/g, " ")}
            </span>
          )}
          {codeSwitch.delta !== null && codeSwitch.delta !== undefined && (
            <span className="badge badge-neutral">
              Δ {Number(codeSwitch.delta) > 0 ? "+" : ""}{(Number(codeSwitch.delta) * 100).toFixed(1)}%
            </span>
          )}
          {codeSwitch.slope !== null && codeSwitch.slope !== undefined && (
            <span className="badge badge-neutral">
              Slope: {Number(codeSwitch.slope).toFixed(3)}
            </span>
          )}
          {codeSwitch.confidence !== null && codeSwitch.confidence !== undefined && (
            <span className="badge badge-info">
              Conf: {(Number(codeSwitch.confidence) * 100).toFixed(0)}%
            </span>
          )}
        </div>
      </div>

      {driftData.length > 0 ? (
        <div style={{ height: "170px", width: "100%" }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={driftData} margin={{ top: 10, right: 20, bottom: 5, left: 0 }}>
              <CartesianGrid stroke="var(--gray-200)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="window" stroke="var(--gray-500)" tick={{ fill: "var(--gray-600)", fontSize: 11 }} />
              <YAxis
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
                stroke="var(--gray-500)"
                tick={{ fill: "var(--gray-600)", fontSize: 11 }}
                width={42}
              />
              <Tooltip
                formatter={(value) => [`${value ?? 0}%`, "Code-Mix / Non-EN Share"]}
              />
              <Area
                type="monotone"
                dataKey="sharePct"
                stroke={modMeta.color}
                fill={modMeta.bg}
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div style={{ background: "var(--gray-50)", border: "var(--border)", borderRadius: "var(--radius-sm)", padding: "12px 14px", fontSize: "0.75rem", color: "var(--gray-600)" }}>
          Insufficient conversation volume for multi-window drift computation (requires at least 12 messages).
          {langTags.length > 0 && ` Detected tags: ${langTags.join(", ")}.`}
        </div>
      )}
    </div>
  );

  if (data.length === 0) {
    return (
      <div className="card" style={{ padding: "24px" }}>
        <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap", marginBottom: "8px" }}>
          <span className="badge" style={getModuleBadgeStyle(mod)}>{mod.toUpperCase()} TAXONOMY</span>
          {conversation.platform && <span className="badge badge-neutral">{conversation.platform}</span>}
          {langTags.map((lt) => (
            <span key={lt} className="badge badge-gold">{lt}</span>
          ))}
        </div>
        <div style={{ fontWeight: 700, marginBottom: "6px" }}>
          {conversation.participants?.join(" ⇄ ")}
        </div>
        <div style={{ fontSize: "0.8125rem", color: "var(--gray-500)" }}>
          No elevated escalation stages detected across {conversation.messages.length} parsed messages (all baseline/none).
        </div>
        {renderCodeSwitchBand()}
      </div>
    );
  }

  const minX = Math.min(...data.map((d) => d.x));
  const maxX = Math.max(...data.map((d) => d.x));

  const formatXAxis = (tickItem: number) => {
    const d = new Date(tickItem);
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  };

  const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: Array<{ payload: ScatterPoint }> }) => {
    if (active && payload && payload.length) {
      const d = payload[0].payload;
      return (
        <div style={{ background: "var(--white)", border: "var(--border)", padding: "10px 14px", borderRadius: "var(--radius-sm)", boxShadow: "0 4px 12px rgba(0,0,0,0.1)" }}>
          <div style={{ fontWeight: 700, color: modMeta.color, fontSize: "0.8125rem", textTransform: "uppercase" }}>
            [{mod.toUpperCase()}] {d.stage.replace(/_/g, " ")}
          </div>
          <div style={{ fontSize: "0.72rem", color: "var(--gray-700)", margin: "2px 0" }}>
            Local: {d.localTime}
          </div>
          <div style={{ fontSize: "0.72rem", color: "var(--gray-500)", marginBottom: "6px" }}>
            UTC: {d.utcTime} (Src TZ: {d.sourceTz})
          </div>
          <div style={{ fontSize: "0.8125rem", color: "var(--gray-900)", marginBottom: "4px" }}>
            Sender: <strong>{d.sender}</strong>
          </div>
          <div className="mono" style={{ fontSize: "0.6875rem", color: "var(--gray-500)" }}>
            Conf: {(d.z * 100).toFixed(1)}% | {d.span} | Lang: {(d.languageTags || [d.language]).join(", ")}
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
        <div>
          <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap", marginBottom: "4px" }}>
            <span className="badge" style={getModuleBadgeStyle(mod)}>{mod.toUpperCase()} TAXONOMY</span>
            {conversation.platform && <span className="badge badge-neutral">{conversation.platform}</span>}
            {conversation.source_timezone && <span className="badge badge-neutral">TZ: {conversation.source_timezone}</span>}
            {langTags.map((lt) => (
              <span key={lt} className="badge badge-gold">{lt}</span>
            ))}
          </div>
          <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--primary)" }}>
            {conversation.participants.join(" ⇄ ")}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="mono" style={{ fontSize: "0.8125rem", color: "var(--gray-900)" }}>
            Trajectory:{" "}
            <span style={{ fontWeight: 700, color: (conversation.trajectory ?? 0) > 0 ? "var(--danger)" : modMeta.color }}>
              {(conversation.trajectory ?? 0) > 0 ? "+" : ""}{conversation.trajectory?.toFixed(2)} stages/day
            </span>
          </div>
          {conversation.drift_ratio && conversation.drift_ratio > 1.5 && (
            <div className="badge badge-warning" style={{ marginTop: "4px" }}>
              ⚠ DRIFT ×{conversation.drift_ratio.toFixed(1)}
            </div>
          )}
        </div>
      </div>

      <div style={{ height: "270px", width: "100%" }}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 10, right: 20, bottom: 20, left: 10 }}>
            <CartesianGrid stroke="var(--gray-200)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              type="number"
              dataKey="x"
              domain={[minX, maxX]}
              tickFormatter={formatXAxis}
              stroke="var(--gray-500)"
              tick={{ fill: "var(--gray-600)", fontSize: 11 }}
            />
            <YAxis
              type="number"
              dataKey="y"
              domain={[1, stages.length - 1]}
              ticks={stages.slice(1).map((_, idx) => idx + 1)}
              tickFormatter={(val) => (stages[val] || "").replace(/_/g, " ")}
              stroke="var(--gray-500)"
              tick={{ fill: "var(--gray-600)", fontSize: 11 }}
              width={145}
            />
            <ZAxis type="number" dataKey="z" range={[30, 90]} />
            <Tooltip content={<CustomTooltip />} cursor={{ strokeDasharray: "3 3" }} />
            <Scatter name="Messages" data={data} fill={modMeta.color}>
              {data.map((entry, index: number) => (
                <circle key={`cell-${index}`} cx={0} cy={0} r={5} fill={modMeta.color} opacity={entry.z} />
              ))}
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <div style={{ fontSize: "0.6875rem", color: "var(--gray-500)", textAlign: "right", marginTop: "4px" }}>
        Timestamps normalized to UTC from {conversation.source_timezone || "UTC"} &bull; Displayed in local + UTC
      </div>

      {renderCodeSwitchBand()}
    </div>
  );
}
