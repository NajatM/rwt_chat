import Anthropic from "@anthropic-ai/sdk";

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type ProviderEvent =
  | { type: "text"; text: string }
  | { type: "usage"; inputTokens: number; outputTokens: number };

// A provider turns a conversation into a stream of text chunks.
// The chat route only depends on this interface.
export interface Provider {
  model: string;
  stream(
    system: string,
    messages: ChatMessage[],
    signal: AbortSignal,
  ): AsyncGenerator<ProviderEvent>;
}

// Real provider backed by the official Anthropic SDK.
// The API key is read from the environment and never leaves the server.
export function createAnthropicProvider(): Provider {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("Missing ANTHROPIC_API_KEY");

  const model = process.env.MODEL ?? "claude-haiku-5-5";
  const client = new Anthropic({
    apiKey,
    timeout: 60_000, // fail instead of hanging forever
    maxRetries: 1,
  });

  return {
    model,
    async *stream(system, messages, signal) {
      const stream = client.messages.stream(
        { model, max_tokens: 1024, system, messages },
        { signal },
      );

      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          yield { type: "text", text: event.delta.text };
        }
      }

      // Token usage is available once the stream has finished
      const final = await stream.finalMessage();
      yield {
        type: "usage",
        inputTokens: final.usage.input_tokens,
        outputTokens: final.usage.output_tokens,
      };
    },
  };
}