// Sends a message and calls the handlers as SSE events arrive.
// The signal lets the UI cancel the request (stop button).
export async function streamMessage(
  conversationId: number,
  content: string,
  handlers: {
    onToken: (text: string) => void;
    onError: (message: string) => void;
    onDone: () => void;
  },
  signal?: AbortSignal,
) {
  const res = await fetch(`/api/conversations/${conversationId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
    signal,
  });

  if (!res.ok || !res.body) {
    handlers.onError("Could not reach the server. Please try again.");
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // SSE events are separated by a blank line
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";

    for (const raw of events) {
      const event = /^event: (.*)$/m.exec(raw)?.[1];
      const data = /^data: (.*)$/m.exec(raw)?.[1];
      if (!event || data === undefined) continue;
      const payload = JSON.parse(data);

      if (event === "token") handlers.onToken(payload.text);
      else if (event === "error") handlers.onError(payload.message);
      else if (event === "done") handlers.onDone();
    }
  }
}