export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8000";

export interface Citation {
  index: number;
  source: string;
  score: number;
  snippet?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  confidence?: number | null;
  error?: boolean;
  created_at?: string;
}

export interface ThreadSummary {
  id: string;
  title: string;
  updated_at: string;
}

export interface KnowledgeDocument {
  id: string;
  filename: string;
  status: "processing" | "ready" | "failed";
  chunks: number;
  error: string | null;
  created_at: string;
}

export interface AgentStep {
  node: string;
  data: {
    sources?: Citation[];
    plan?: string[];
    tools?: string[];
    confidence?: number;
    critique?: string;
    needs_revision?: boolean;
    error?: string | null;
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, init);
  if (!res.ok) {
    let detail = res.statusText;
    try {
      detail = (await res.json()).detail ?? detail;
    } catch {
      /* body was not JSON */
    }
    throw new Error(detail);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
  listThreads: () => request<ThreadSummary[]>("/api/v1/threads"),
  getMessages: (threadId: string) =>
    request<ChatMessage[]>(`/api/v1/threads/${encodeURIComponent(threadId)}/messages`),
  deleteThread: (threadId: string) =>
    request<void>(`/api/v1/threads/${encodeURIComponent(threadId)}`, { method: "DELETE" }),
  listDocuments: () => request<KnowledgeDocument[]>("/api/v1/documents"),
  uploadDocument: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<KnowledgeDocument>("/api/v1/documents/ingest", { method: "POST", body: form });
  },
  deleteDocument: (id: string) =>
    request<void>(`/api/v1/documents/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

export function newThreadId(): string {
  return crypto.randomUUID();
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
