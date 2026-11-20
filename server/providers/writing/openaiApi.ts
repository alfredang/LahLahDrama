// Direct OpenAI API (Responses endpoint). Needs OPENAI_API_KEY and OPENAI_MODEL in the environment
// or the git-ignored .env. There is no default model on purpose: name the one your account has.
//
// UNVERIFIED: written from the public Responses API shape (POST /v1/responses with
// { model, instructions, input }; text is read from output[].content[].text). No live call was made
// while building this adapter, and no model id was checked.
import { hasKey } from "../../env";
import type { WritingProvider } from "../types";

export const openaiApi: WritingProvider = {
  id: "openai-api",
  label: "OpenAI API (OPENAI_API_KEY + OPENAI_MODEL)",
  paid: true,
  status: "unverified",
  note: "Calls POST /v1/responses. Set OPENAI_MODEL yourself; no model id or live call was checked during the build.",
  available: async () => hasKey("OPENAI_API_KEY") && hasKey("OPENAI_MODEL"),
  async write({ system, prompt }) {
    const res = await fetch(`${process.env.OPENAI_BASE_URL || "https://api.openai.com/v1"}/responses`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({ model: process.env.OPENAI_MODEL, instructions: system, input: prompt }),
    });
    if (res.status === 401) throw new Error("OpenAI rejected the key. Check OPENAI_API_KEY in your .env.");
    if (res.status === 429) throw new Error("OpenAI is rate-limiting this key. Wait a minute and try again.");
    if (!res.ok) throw new Error(`OpenAI returned an error (${res.status}).`);
    const j = (await res.json()) as { output_text?: string; output?: { content?: { type?: string; text?: string }[] }[] };
    const text = j.output_text ?? (j.output ?? []).flatMap((o) => o.content ?? []).map((c) => c.text ?? "").join("");
    if (!text.trim()) throw new Error("OpenAI returned no text.");
    return text;
  },
};
