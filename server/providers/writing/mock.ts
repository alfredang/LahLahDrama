// The mock writer never calls a model. The pipeline hands it a marker and uses the deterministic
// drafts in shared/draft.ts instead, so every step runs with no key and no cost.
import type { WritingProvider } from "../types";

export const MOCK_WRITER_REPLY = "__LAHLAH_MOCK_WRITER__";

export const mockWriter: WritingProvider = {
  id: "mock",
  label: "Practice writer (no AI, no cost)",
  paid: false,
  status: "verified",
  note: "Fills each step with a sample draft built from your story. Rewrite it yourself, or choose Claude Code or Codex.",
  available: async () => true,
  write: async () => MOCK_WRITER_REPLY,
};
