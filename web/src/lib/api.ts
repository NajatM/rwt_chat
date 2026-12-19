// Types shared by the UI
export type Conversation = {
  id: number;
  title: string;
  system_prompt: string;
  created_at: string;
};

export type Message = {
  id: number;
  role: "user" | "assistant";
  content: string;
  created_at: string;
};

export type ConversationWithMessages = Conversation & { messages: Message[] };

// All calls go to /api/..., which Next.js forwards to Express
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return (await res.json()) as T;
}

export const listConversations = () => request<Conversation[]>("/conversations");

export const getConversation = (id: number) =>
  request<ConversationWithMessages>(`/conversations/${id}`);

export const createConversation = (title?: string, systemPrompt?: string) =>
  request<Conversation>("/conversations", {
    method: "POST",
    body: JSON.stringify({ title, system_prompt: systemPrompt }),
  });

export const updateSystemPrompt = (id: number, systemPrompt: string) =>
  request<Conversation>(`/conversations/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ system_prompt: systemPrompt }),
  });
// Delete a conversation (the API answers 204 with no body)
export async function deleteConversation(id: number): Promise<void> {
  const res = await fetch(`/api/conversations/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
}
