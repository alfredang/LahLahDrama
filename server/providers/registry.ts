import type { ProviderInfo } from "../../shared/types";
import { higgsfieldImage, higgsfieldVoice, seedanceOnHiggsfield } from "./media/higgsfield";
import { REST_VIDEO } from "./media/restSites";
import { higgsfieldMcp } from "./media/higgsfieldMcp";
import { mockMedia } from "./media/mock";
import { codexImage } from "./media/codexImage";
import type { MediaProvider, WritingProvider } from "./types";
import { anthropicApi } from "./writing/anthropicApi";
import { claudeCode } from "./writing/claudeCode";
import { codexCli } from "./writing/codexCli";
import { mockWriter } from "./writing/mock";
import { openaiApi } from "./writing/openaiApi";

export const WRITERS: WritingProvider[] = [mockWriter, claudeCode, codexCli, anthropicApi, openaiApi];
export const MEDIA: Record<"image" | "video" | "voice", MediaProvider[]> = {
  image: [mockMedia, codexImage, higgsfieldImage],
  video: [mockMedia, higgsfieldMcp, seedanceOnHiggsfield, ...REST_VIDEO],
  voice: [mockMedia, higgsfieldVoice],
};

/** Unknown or missing ids fall back to the mock, so a series file from another machine still opens. */
export const writer = (id: string): WritingProvider => WRITERS.find((w) => w.id === id) ?? mockWriter;
export const media = (kind: "image" | "video" | "voice", id: string): MediaProvider => MEDIA[kind].find((m) => m.id === id) ?? mockMedia;

export async function providerInfos(): Promise<ProviderInfo[]> {
  const w = WRITERS.map(async (p) => ({ id: p.id, kind: "writing" as const, label: p.label, available: await p.available(), paid: p.paid, status: p.status, note: p.note }));
  const m = (Object.keys(MEDIA) as ("image" | "video" | "voice")[]).flatMap((kind) =>
    MEDIA[kind].map(async (p) => ({ id: p.id, kind, label: p.label, available: await p.available(), paid: p.paid, status: p.status, note: p.note })),
  );
  return Promise.all([...w, ...m]);
}
