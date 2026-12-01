"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Bot, FileText, Loader2, Send, User, Zap } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AgentStep, api, ChatMessage, WS_URL, API_URL } from "@/lib/api";

interface ChatUIProps {
  threadId: string;
  onTurnStart?: () => void;
  onAgentStep?: (step: AgentStep) => void;
  onTurnComplete?: () => void;
}

const SUGGESTIONS = [
  "Summarize the documents in the knowledge base",
  "What tables exist in the database?",
  "What are the key points of our travel policy?",
];

const PENDING_ID = "pending";

export function ChatUI({ threadId, onTurnStart, onAgentStep, onTurnComplete }: ChatUIProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<"ready" | "live" | "offline">("ready");
  const wsRef = useRef<WebSocket | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onAgentStep, onTurnComplete });
  callbacks.current = { onAgentStep, onTurnComplete };

  // Load the conversation and drop the socket of the previous thread
  useEffect(() => {
    wsRef.current?.close();
    wsRef.current = null;
    setIsLoading(false);
    setMessages([]);
    let cancelled = false;
    api
      .getMessages(threadId)
      .then((m) => !cancelled && setMessages(m))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [threadId]);

  useEffect(() => () => wsRef.current?.close(), []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const resolvePending = useCallback((message: Omit<ChatMessage, "id">) => {
    setMessages((prev) => [
      ...prev.filter((m) => m.id !== PENDING_ID),
      { id: crypto.randomUUID(), ...message },
    ]);
    setIsLoading(false);
  }, []);

  const connect = useCallback((): Promise<WebSocket> => {
    const existing = wsRef.current;
    if (existing?.readyState === WebSocket.OPEN) return Promise.resolve(existing);

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${WS_URL}/ws/agent/${encodeURIComponent(threadId)}`);
      const timer = setTimeout(() => reject(new Error("timeout")), 5000);
      ws.onopen = () => {
        clearTimeout(timer);
        setStatus("live");
        resolve(ws);
      };
      ws.onerror = () => {
        clearTimeout(timer);
        setStatus("offline");
        reject(new Error("WebSocket error"));
      };
      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        setStatus((s) => (s === "live" ? "ready" : s));
      };
      ws.onmessage = (event) => {
        if (wsRef.current !== ws) return; // message from a thread we left
        const data = JSON.parse(event.data);
        if (data.type === "node_update") {
          callbacks.current.onAgentStep?.({ node: data.node, data: data.data ?? {} });
        } else if (data.type === "done") {
          resolvePending({
            role: "assistant",
            content: data.answer,
            citations: data.citations,
            confidence: data.confidence,
          });
          callbacks.current.onTurnComplete?.();
        } else if (data.type === "error") {
          resolvePending({ role: "assistant", content: data.message, error: true });
        }
      };
      wsRef.current = ws;
    });
  }, [threadId, resolvePending]);

  const sendViaRest = async (task: string) => {
    try {
      const res = await fetch(`${API_URL}/api/v1/agent/invoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, thread_id: threadId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? res.statusText);
      resolvePending({ role: "assistant", content: data.answer, citations: data.citations, confidence: data.confidence });
      callbacks.current.onTurnComplete?.();
    } catch (e) {
      resolvePending({ role: "assistant", content: e instanceof Error ? e.message : "Request failed", error: true });
    }
  };

  const sendMessage = async (text?: string) => {
    const task = (text ?? input).trim();
    if (!task || isLoading) return;
    setInput("");
    setIsLoading(true);
    onTurnStart?.();
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: task },
      { id: PENDING_ID, role: "assistant", content: "" },
    ]);
    try {
      const ws = await connect();
      ws.send(JSON.stringify({ task }));
    } catch {
      await sendViaRest(task);
    }
  };

  return (
    <div className="flex flex-col flex-1 h-full min-w-0">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-800 bg-gray-900">
        <Zap className="w-5 h-5 text-violet-400" />
        <h1 className="font-semibold text-white">Enterprise AI Agent</h1>
        <span
          className={`ml-auto text-xs px-2 py-1 rounded-full ${
            status === "live" ? "bg-green-900 text-green-400" : status === "offline" ? "bg-red-900 text-red-400" : "bg-gray-800 text-gray-400"
          }`}
        >
          {status === "live" ? "● Live" : status === "offline" ? "● Offline" : "○ Ready"}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-5">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-4 text-gray-400">
            <Bot className="w-12 h-12 text-violet-400 opacity-70" />
            <p className="text-lg font-medium text-gray-200">Ask anything about your company data</p>
            <p className="text-sm text-gray-500 text-center max-w-md">
              Upload documents in the knowledge base panel, then ask questions. Answers cite their sources.
            </p>
            <div className="flex flex-wrap justify-center gap-2 mt-2 max-w-xl">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => sendMessage(s)}
                  className="text-xs px-3 py-2 rounded-full border border-gray-700 hover:border-violet-500 hover:text-white transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            {msg.role === "assistant" && (
              <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${msg.error ? "bg-red-700" : "bg-violet-600"}`}>
                {msg.error ? <AlertTriangle className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>
            )}
            <div
              className={`max-w-2xl rounded-2xl px-4 py-3 ${
                msg.role === "user"
                  ? "bg-violet-600 text-white"
                  : msg.error
                    ? "bg-red-950 border border-red-800 text-red-200"
                    : "bg-gray-800 text-gray-100"
              }`}
            >
              {msg.id === PENDING_ID ? (
                <div className="flex items-center gap-2 text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm">Agent is working…</span>
                </div>
              ) : msg.role === "user" ? (
                <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
              ) : (
                <div className="markdown text-sm">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                </div>
              )}

              {msg.citations && msg.citations.length > 0 && (
                <div className="mt-3 pt-2 border-t border-gray-700 flex flex-wrap gap-1.5">
                  {msg.citations.map((c) => (
                    <span
                      key={c.index}
                      title={c.snippet}
                      className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-gray-900 text-gray-300 border border-gray-700"
                    >
                      <FileText className="w-3 h-3" /> [{c.index}] {c.source}
                    </span>
                  ))}
                </div>
              )}
              {typeof msg.confidence === "number" && msg.confidence > 0 && (
                <p className="mt-2 text-[11px] text-gray-500">Confidence {Math.round(msg.confidence * 100)}%</p>
              )}
            </div>
            {msg.role === "user" && (
              <div className="w-8 h-8 rounded-full bg-gray-700 flex items-center justify-center flex-shrink-0">
                <User className="w-4 h-4" />
              </div>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="px-6 py-4 border-t border-gray-800 bg-gray-900">
        <div className="flex gap-3 items-end">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Ask a question or describe a task… (Shift+Enter for a new line)"
            rows={1}
            className="flex-1 bg-gray-800 text-white rounded-xl px-4 py-3 resize-none focus:outline-none focus:ring-2 focus:ring-violet-500 placeholder-gray-500 text-sm"
          />
          <button
            onClick={() => sendMessage()}
            disabled={!input.trim() || isLoading}
            className="p-3 bg-violet-600 rounded-xl hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
