// Turn any provider failure into a clear message for the user
export function toUserError(err: unknown): { status: number; message: string } {
  const status = (err as { status?: number })?.status;
  const name = (err as { name?: string })?.name;

  if (status === 429) {
    return { status: 429, message: "Too many requests. Please wait a moment and try again." };
  }
  if (name === "APIConnectionTimeoutError" || name === "TimeoutError") {
    return { status: 504, message: "The model took too long to answer. Please try again." };
  }
  if (status === 529) {
    return {
      status: 503,
      message: "The AI service is overloaded right now. Please try again in a moment.",
    };
  }
  if (status !== undefined && status >= 500) {
    return {
      status: 503,
      message: "The AI service is temporarily unavailable. Please try again later.",
    };
  }
  if (status === 401 || status === 403) {
    return { status: 500, message: "The server's API key is invalid. Contact the administrator." };
  }
  if (status === 404) {
    return { status: 500, message: "The configured model was not found." };
  }
  return { status: 500, message: "Something went wrong. Please try again." };
}