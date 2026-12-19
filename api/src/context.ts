import type { ChatMessage } from "./llm.js";

// Rough estimate: about 4 characters per token
export const estimateTokens = (text: string) => Math.ceil(text.length / 4);

// Keep the most recent messages that fit in the budget (trim strategy):
// simple, free and predictable
export function trimToBudget(
  system: string,
  messages: ChatMessage[],
  maxTokens: number,
): ChatMessage[] {
  let budget = maxTokens - estimateTokens(system);
  const kept: ChatMessage[] = [];

  // Walk from newest to oldest, stop when the budget is used up
  for (let i = messages.length - 1; i >= 0; i--) {
    const cost = estimateTokens(messages[i].content);
    if (cost > budget && kept.length > 0) break;
    budget -= cost;
    kept.unshift(messages[i]);
  }

  // The API requires the first message to be from the user
  while (kept.length > 1 && kept[0].role !== "user") kept.shift();
  return kept;
}