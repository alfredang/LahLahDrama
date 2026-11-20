// Direct Claude API through the official SDK. Needs ANTHROPIC_API_KEY (or another credential the SDK
// resolves on its own) in the environment or the git-ignored .env.
//
// Model: claude-opus-5-5 unless LAHLAH_ANTHROPIC_MODEL names another. Effort is set explicitly
// because this model defaults to medium. Server-side refusal fallback is switched on, so a declined
// request is retried on a fallback model inside the same call.
// UNVERIFIED: no live call was made while building this adapter (it would spend API credit).
import { hasKey } from "../../env";
import type { WritingProvider } from "../types";

export const anthropicApi: WritingProvider = {
  id: "anthropic-api",
  label: "Claude API (ANTHROPIC_API_KEY)",
  paid: true,
  status: "unverified",
  note: "Calls the Claude API with the official SDK. Written to the current SDK reference; no live call was made during the build.",
  available: async () => hasKey("ANTHROPIC_API_KEY") || hasKey("ANTHROPIC_AUTH_TOKEN"),
  async write({ system, prompt }) {
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    const client = new Anthropic(); // credentials come from the environment
    try {
      const response = await client.beta.messages.create({
        model: process.env.LAHLAH_ANTHROPIC_MODEL || "claude-opus-5-5",
        max_tokens: 16000,
        system,
        output_config: { effort: "medium" },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        messages: [{ role: "user", content: prompt }],
      } as never);
      const r = response as unknown as { stop_reason?: string; content: { type: string; text?: string }[] };
      if (r.stop_reason === "refusal") throw new Error("Claude declined this request. Reword the brief and try again.");
      const text = r.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
      if (!text.trim()) throw new Error("Claude returned no text.");
      return text;
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new Error("The Claude API rejected the key. Check ANTHROPIC_API_KEY in your .env.");
      if (e instanceof Anthropic.RateLimitError) throw new Error("The Claude API is rate-limiting this key. Wait a minute and try again.");
      if (e instanceof Anthropic.APIConnectionError) throw new Error("Could not reach the Claude API. Check your connection.");
      if (e instanceof Anthropic.APIError) throw new Error(`The Claude API returned an error (${e.status ?? "no status"}).`);
      throw e;
    }
  },
};
