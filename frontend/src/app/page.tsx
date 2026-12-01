"use client";
import { useCallback, useState } from "react";
import { ChatUI } from "@/components/ChatUI";
import { AgentTrace } from "@/components/AgentTrace";
import { Sidebar } from "@/components/Sidebar";
import { AgentStep, newThreadId } from "@/lib/api";

export default function Home() {
  const [activeThread, setActiveThread] = useState<string>(() => newThreadId());
  const [agentSteps, setAgentSteps] = useState<AgentStep[]>([]);
  const [threadsVersion, setThreadsVersion] = useState(0);

  const selectThread = useCallback((id: string) => {
    setActiveThread(id);
    setAgentSteps([]);
  }, []);

  return (
    <div className="flex h-screen bg-gray-950 text-white overflow-hidden">
      <Sidebar
        activeThread={activeThread}
        refreshKey={threadsVersion}
        onSelectThread={selectThread}
        onNewThread={() => selectThread(newThreadId())}
        onThreadDeleted={(id) => id === activeThread && selectThread(newThreadId())}
      />
      <main className="flex-1 flex min-w-0">
        <ChatUI
          threadId={activeThread}
          onTurnStart={() => setAgentSteps([])}
          onAgentStep={(step) => setAgentSteps((prev) => [...prev, step])}
          onTurnComplete={() => setThreadsVersion((v) => v + 1)}
        />
        <AgentTrace steps={agentSteps} className="w-80 border-l border-gray-800 hidden lg:flex" />
      </main>
    </div>
  );
}
