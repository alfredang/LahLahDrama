// One interface for every writer and every media tool, so a step can switch provider without the
// pipeline knowing. Adding a provider = one file here + one line in registry.ts.
import type { ProviderInfo } from "../../shared/types";

export interface WriteRequest {
  system: string;
  prompt: string;
}
export interface WritingProvider {
  id: string;
  label: string;
  paid: boolean;
  status: ProviderInfo["status"];
  note: string;
  available(): Promise<boolean>;
  /** Returns the model's text. Throws a plain-English Error when it cannot. */
  write(req: WriteRequest): Promise<string>;
}

export interface MediaJob {
  kind: "image" | "video" | "voice";
  label: string; // "Shot 3 v2", "Character sheet: Mei Lin"
  prompt: string;
  references: string[]; // absolute paths: character sheet, backplate
  seconds: number; // video and voice
  aspect: string; // "9:16"
  outBase: string; // absolute path without extension; the provider picks the extension
  voice?: { id?: string; type?: string; variant?: string };
}
export interface MediaResult {
  file: string; // absolute path of the saved asset
  tool: string; // goes in the Prompt Log "tool" column
  note: string;
}
export interface MediaProvider {
  id: string;
  label: string;
  kinds: MediaJob["kind"][];
  paid: boolean;
  status: ProviderInfo["status"];
  note: string;
  available(): Promise<boolean>;
  /** Credits this job would cost, without creating it. null = cannot be quoted. */
  estimate(job: MediaJob): Promise<number | null>;
  generate(job: MediaJob): Promise<MediaResult>;
}
