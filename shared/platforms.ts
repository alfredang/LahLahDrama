// The video sites this app can film through with the learner's own key. One row per site: the names of
// its keys (values are never stored here), where to get one, and the provider that talks to it.
// Sites with no usable API for a picture kept on this computer (Akool, Pika, Meta Muse, ChatGPT and
// others) are filmed by hand instead: see shared/tools.ts.
export interface Platform {
  id: string;
  name: string;
  provider: string; // MediaProvider id in server/providers/media/restSites.ts
  best: string; // a few words for its card
  keys: { env: string; label: string }[];
  keys_page: string; // where the learner makes a key
  unit: string; // what that site charges in, for the "cost of one second" box
}
export const PLATFORMS: Platform[] = [
  { id: "kling", name: "Kling AI", provider: "kling-api", best: "People who keep the same face", keys: [{ env: "KLING_API_KEY", label: "API key" }], keys_page: "https://kling.ai/dev/api-key", unit: "credits or US$" },
  { id: "heygen", name: "HeyGen", provider: "heygen-api", best: "HeyGen Video 1: clips from a prompt and a picture", keys: [{ env: "HEYGEN_API_KEY", label: "API key" }], keys_page: "https://developers.heygen.com/", unit: "credits or US$" },
  { id: "openart", name: "OpenArt", provider: "openart-api", best: "Seedance, Kling and Wan under one key", keys: [{ env: "OPENART_API_KEY", label: "API key" }], keys_page: "https://platform.openart.ai/", unit: "credits" },
  { id: "runway", name: "Runway", provider: "runway-api", best: "Camera moves and film look", keys: [{ env: "RUNWAYML_API_SECRET", label: "API secret" }], keys_page: "https://dev.runwayml.com/", unit: "credits" },
  { id: "luma", name: "Luma", provider: "luma-api", best: "Smooth motion from one picture", keys: [{ env: "LUMA_AGENTS_API_KEY", label: "API key" }], keys_page: "https://docs.agents.lumalabs.ai/guides/quickstart/", unit: "credits" },
  { id: "hailuo", name: "Hailuo (MiniMax)", provider: "minimax-api", best: "Expressive faces and acting", keys: [{ env: "MINIMAX_API_KEY", label: "API key" }], keys_page: "https://platform.minimax.io/", unit: "US$" },
  { id: "gemini", name: "Google Gemini Omni", provider: "gemini-api", best: "Clips with speech and sound", keys: [{ env: "GEMINI_API_KEY", label: "API key" }], keys_page: "https://aistudio.google.com/apikey", unit: "US$" },
  { id: "fal", name: "fal.ai", provider: "fal-api", best: "Many video models under one key", keys: [{ env: "FAL_KEY", label: "API key" }], keys_page: "https://fal.ai/dashboard/keys", unit: "US$" },
  { id: "vidu", name: "Vidu", provider: "vidu-api", best: "Quick picture-to-video", keys: [{ env: "VIDU_API_KEY", label: "API key" }], keys_page: "https://platform.vidu.com/", unit: "credits" },
  { id: "pixverse", name: "PixVerse", provider: "pixverse-api", best: "Fast clips, up to a minute", keys: [{ env: "PIXVERSE_API_KEY", label: "API key" }], keys_page: "https://platform.pixverse.ai/", unit: "credits" },
  { id: "seedance", name: "Seedance (BytePlus)", provider: "seedance-ark", best: "Seedance straight from its maker", keys: [{ env: "ARK_API_KEY", label: "API key" }], keys_page: "https://console.byteplus.com/ark", unit: "US$" },
];
/** Where the learner's own cost per second of video is kept. Not a secret. */
export const rateEnv = (id: string) => `LAHLAH_RATE_${id.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
