import React from "react";
import { Bot } from "lucide-react";
import { Card, CardHeader, CardBody } from "./ui/Card";
import { Badge } from "./ui/Badge";
import { EmptyState } from "./ui/StatusState";

export default function BotDetectorPanel({ botDetection }) {
  if (!botDetection) return <EmptyState icon={Bot} title="Bot detection data unavailable" />;

  const {
    signal_validity = "VALID",
    spike_detected,
    bot_activity_score = 0,
    burst_detected,
    burst_severity = 0,
    coordinated_manipulation,
    coordination_score = 0,
    order_flow_toxicity = 0,
    time_to_event_histogram = [],
  } = botDetection;

  const velocityDisplay = (bot_activity_score * 120).toFixed(1);
  const tone =
    signal_validity === "INVALID"
      ? "negative"
      : signal_validity === "SUSPICIOUS"
      ? "warning"
      : "positive";

  const histCounts = time_to_event_histogram.map((e) =>
    typeof e === "object" ? e.count ?? 0 : Number(e ?? 0)
  );
  const histMax = Math.max(...histCounts, 1);

  return (
    <Card>
      <CardHeader
        title="HFT Bot Detector"
        subtitle="Algorithmic activity and burst screening"
        icon={Bot}
        action={<Badge tone={tone}>{signal_validity}</Badge>}
      />

      <CardBody className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <div className="p-3.5 rounded-lg bg-neutral-950 border border-neutral-800">
            <p className="text-xs text-neutral-400">Est. Post Velocity</p>
            <p className={`text-xl font-bold font-mono mt-1 ${spike_detected ? "text-amber-400" : "text-neutral-100"}`}>
              {velocityDisplay} <span className="text-xs font-normal text-neutral-400">/ hr</span>
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-neutral-950 border border-neutral-800">
            <p className="text-xs text-neutral-400">Flow Toxicity (VPIN)</p>
            <p className={`text-xl font-bold font-mono mt-1 ${order_flow_toxicity > 0.7 ? "text-red-400" : "text-neutral-100"}`}>
              {Number(order_flow_toxicity).toFixed(2)}
            </p>
          </div>
        </div>

        {(burst_detected || coordinated_manipulation) && (
          <div className="flex flex-wrap gap-2">
            {burst_detected && (
              <Badge tone="warning">Burst {(burst_severity * 100).toFixed(0)}%</Badge>
            )}
            {coordinated_manipulation && (
              <Badge tone="negative">Coordinated {(coordination_score * 100).toFixed(0)}%</Badge>
            )}
          </div>
        )}

        {histCounts.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-neutral-400">Time-to-Event Distribution</p>
            <div className="h-16 flex items-end gap-1 p-2 rounded-lg bg-neutral-950 border border-neutral-800">
              {histCounts.map((val, idx) => (
                <div
                  key={idx}
                  className="flex-1 bg-blue-500/70 rounded-t-sm"
                  style={{ height: `${Math.max(8, (val / histMax) * 100)}%` }}
                  title={`Bin ${idx + 1}: ${val}`}
                />
              ))}
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
