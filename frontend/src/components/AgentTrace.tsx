"use client";
import { AlertTriangle, Brain, CheckCircle, Eye, Wrench } from "lucide-react";
import { AgentStep } from "@/lib/api";

const NODES: Record<string, { label: string; icon: any; color: string }> = {
  memory_retrieval: { label: "Knowledge search", icon: Eye, color: "text-blue-400" },
  planner: { label: "Planner", icon: Brain, color: "text-yellow-400" },
  executor: { label: "Executor", icon: Wrench, color: "text-green-400" },
  critic: { label: "Quality check", icon: CheckCircle, color: "text-violet-400" },
  handle_error: { label: "Error", icon: AlertTriangle, color: "text-red-400" },
};

function StepDetails({ step }: { step: AgentStep }) {
  const d = step.data;
  switch (step.node) {
    case "memory_retrieval":
      return d.sources && d.sources.length > 0 ? (
        <ul className="mt-1 space-y-0.5">
          {d.sources.map((s) => (
            <li key={s.index} className="text-xs text-gray-400 truncate">
              [{s.index}] {s.source} · {(s.score * 100).toFixed(0)}% match
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-gray-500">No matching documents</p>
      );
    case "planner":
      return (
        <ol className="mt-1 space-y-0.5">
          {(d.plan ?? []).map((s, j) => (
            <li key={j} className="text-xs text-gray-400" title={s}>
              {j + 1}. {s}
            </li>
          ))}
        </ol>
      );
    case "executor":
      return (
        <p className="mt-1 text-xs text-gray-400">
          {d.tools && d.tools.length > 0 ? `Tools used: ${d.tools.join(", ")}` : "Answered without tools"}
        </p>
      );
    case "critic": {
      const pct = Math.round((d.confidence ?? 0) * 100);
      return (
        <div className="mt-1">
          <div className="w-full bg-gray-800 rounded-full h-1.5">
            <div className="bg-violet-500 h-1.5 rounded-full" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            {pct}% confidence{d.needs_revision ? " · revising" : " · accepted"}
          </p>
          {d.needs_revision && d.critique && (
            <p className="text-xs text-gray-500 mt-1 line-clamp-3" title={d.critique}>{d.critique}</p>
          )}
        </div>
      );
    }
    default:
      return d.error ? <p className="mt-1 text-xs text-red-400">{d.error}</p> : null;
  }
}

export function AgentTrace({ steps, className }: { steps: AgentStep[]; className?: string }) {
  return (
    <aside className={`flex flex-col bg-gray-950 p-4 overflow-y-auto ${className ?? ""}`}>
      <h2 className="text-sm font-semibold text-gray-400 mb-4 uppercase tracking-wider">Agent reasoning</h2>
      {steps.length === 0 && (
        <p className="text-xs text-gray-500">Send a message to see each step the agent takes.</p>
      )}
      <div className="space-y-3">
        {steps.map((step, i) => {
          const meta = NODES[step.node] ?? { label: step.node, icon: Brain, color: "text-gray-400" };
          const Icon = meta.icon;
          return (
            <div key={i} className="flex gap-3 p-3 bg-gray-900 rounded-lg border border-gray-800">
              <Icon className={`w-4 h-4 mt-0.5 flex-shrink-0 ${meta.color}`} />
              <div className="flex-1 min-w-0">
                <p className={`text-xs font-medium ${meta.color}`}>{meta.label}</p>
                <StepDetails step={step} />
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
