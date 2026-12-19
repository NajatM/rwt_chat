"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  type Conversation,
  type Message,
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  updateSystemPrompt,
} from "@/lib/api";
import { streamMessage } from "@/lib/stream";

export default function Home() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Reload the conversation list from the API
  const refreshList = useCallback(async () => {
    try {
      setConversations(await listConversations());
    } catch {
      setError("Could not load conversations.");
    }
  }, []);

  // Initial load: fetch inside the effect, set state only after the await
  useEffect(() => {
    let cancelled = false;
    listConversations()
      .then((list) => {
        if (!cancelled) setConversations(list);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load conversations.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep the view scrolled to the newest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Open an existing conversation
  async function openConversation(id: number) {
    setError(null);
    try {
      const conv = await getConversation(id);
      setActiveId(id);
      setMessages(conv.messages);
      setSystemPrompt(conv.system_prompt);
    } catch {
      setError("Could not open this conversation.");
    }
  }

  // Start a new conversation
  async function newChat() {
    setError(null);
    try {
      const conv = await createConversation();
      await refreshList();
      setActiveId(conv.id);
      setMessages([]);
      setSystemPrompt(conv.system_prompt);
    } catch {
      setError("Could not create a conversation.");
    }
  }

  async function saveSystemPrompt() {
    if (activeId === null) return;
    try {
      await updateSystemPrompt(activeId, systemPrompt);
    } catch {
      setError("Could not save the system prompt.");
    }
  }

  // Delete a conversation after confirmation
  async function removeConversation(id: number) {
    if (!window.confirm("Delete this conversation?")) return;
    setError(null);
    try {
      await deleteConversation(id);
      // If the open conversation was deleted, go back to the empty view
      if (id === activeId) {
        setActiveId(null);
        setMessages([]);
        setSystemPrompt("");
      }
      await refreshList();
    } catch {
      setError("Could not delete the conversation.");
    }
  }

  async function send() {
    const content = input.trim();
    if (activeId === null || content === "" || streaming) return;

    setError(null);
    setInput("");
    setStreaming(true);

    // Show the user message and an empty assistant message right away
    setMessages((prev) => [
      ...prev,
      { id: -1, role: "user", content, created_at: "" },
      { id: -2, role: "assistant", content: "", created_at: "" },
    ]);

    try {
      await streamMessage(activeId, content, {
        // Append each token to the last (assistant) message
        onToken: (text) =>
          setMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            copy[copy.length - 1] = { ...last, content: last.content + text };
            return copy;
          }),
        onError: (message) => setError(message),
        onDone: () => {},
      });
    } catch {
      setError("Connection lost. Please try again.");
    }

    setStreaming(false);
    // Reload from the database so ids match the saved messages
    try {
      const conv = await getConversation(activeId);
      setMessages(conv.messages);
    } catch {
      /* keep what is on screen */
    }
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <button className="new" onClick={newChat}>
          + New chat
        </button>
        {conversations.map((c, index) => (
          <div key={c.id} className={`conv-row ${c.id === activeId ? "active" : ""}`}>
            <button className="conv" onClick={() => openConversation(c.id)}>
              {c.title} #{conversations.length - index}
            </button>
            <button className="del" title="Delete" onClick={() => removeConversation(c.id)}>
              ×
            </button>
          </div>
        ))}
      </aside>

      <main className="main">
        {activeId === null ? (
          <p className="empty">Select a conversation or start a new one.</p>
        ) : (
          <>
            <div className="system">
              <textarea
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="System prompt"
              />
              <button onClick={saveSystemPrompt}>Save</button>
            </div>

            <div className="messages">
              {messages.map((m, i) => (
                <div key={`${m.id}-${i}`} className={`msg ${m.role}`}>
                  {m.content}
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            {error && <div className="error">{error}</div>}

            <div className="composer">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                placeholder="Type a message (Enter to send)"
              />
              <button onClick={send} disabled={streaming || input.trim() === ""}>
                {streaming ? "..." : "Send"}
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
