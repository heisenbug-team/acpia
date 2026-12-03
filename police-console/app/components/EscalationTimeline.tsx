"use client";
import { ResponsiveContainer, ScatterChart, Scatter, XAxis, YAxis, ZAxis, Tooltip, CartesianGrid } from "recharts";
import { MODULE_STAGES, formatDualTimestamp } from "@/lib/global";

export function EscalationTimeline({ conversation }: { conversation: any }) {
  if (!conversation || !conversation.messages) return <div className="card">No timeline data available.</div>;

  const mod = (conversation.module || "guard").toLowerCase();
  const stages = MODULE_STAGES[mod] || MODULE_STAGES.guard;
  const langTags: string[] = conversation.code_switch?.language_tags || [];

  const data = conversation.messages.map((m: any) => {
    const d = new Date(m.sent_at);
    const dual = formatDualTimestamp(m.sent_at);
    const stageIdx = stages.indexOf(m.stage);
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
  }).filter((d: any) => d.y > 0);

  if (data.length === 0) {
    return (
      <div className="card" style={{ padding: "24px" }}>
        <div style={{ fontWeight: 700, marginBottom: "6px" }}>
          {conversation.participants?.join(" ⇄ ")} ({mod.toUpperCase()} · {conversation.platform || "chat"})
        </div>
        <div style={{ fontSize: "0.8125rem", color: "var(--gray-500)" }}>
          No elevated escalation stages detected across {conversation.messages.length} parsed messages (all baseline/none).
          {langTags.length > 0 && ` Detected language tags: ${langTags.join(", ")}.`}
        </div>
      </div>
    );
  }

  const minX = Math.min(...data.map((d: any) => d.x));
  const maxX = Math.max(...data.map((d: any) => d.x));

  const formatXAxis = (tickItem: number) => {
    const d = new Date(tickItem);
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  };

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const d = payload[0].payload;
      return (
        <div style={{ background: "var(--white)", border: "var(--border)", padding: "10px 14px", borderRadius: "var(--radius-sm)", boxShadow: "0 4px 12px rgba(0,0,0,0.1)" }}>
          <div style={{ fontWeight: 700, color: "var(--primary)", fontSize: "0.8125rem", textTransform: "uppercase" }}>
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
            <span className="badge badge-info">{mod.toUpperCase()} TAXONOMY</span>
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
            <span style={{ fontWeight: 700, color: conversation.trajectory > 0 ? "var(--danger)" : "var(--primary)" }}>
              {conversation.trajectory > 0 ? "+" : ""}{conversation.trajectory?.toFixed(2)} stages/day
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
            <Scatter name="Messages" data={data} fill="var(--primary)">
              {data.map((entry: any, index: number) => (
                <circle key={`cell-${index}`} cx={0} cy={0} r={5} fill="var(--primary)" opacity={entry.z} />
              ))}
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <div style={{ fontSize: "0.6875rem", color: "var(--gray-500)", textAlign: "right", marginTop: "4px" }}>
        Timestamps normalized to UTC from {conversation.source_timezone || "UTC"} &bull; Displayed in local + UTC
      </div>
    </div>
  );
}
