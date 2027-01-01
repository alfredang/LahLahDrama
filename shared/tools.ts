// The places a learner can film by hand. Every one gets the same prompt text and the same pictures, in a ZIP.
// The first three are the course's own; the rest are the other video sites a learner may already pay for.
export type FilmTool = "meta" | "higgsfield" | "chatgpt" | "kling" | "openart" | "akool" | "heygen" | "runway" | "luma" | "pika" | "hailuo" | "veo" | "pixverse" | "vidu" | "dreamina";
export interface FilmToolInfo {
  id: FilmTool;
  name: string;
  short: string; // on buttons: "Open Muse"
  made: string; // how results and the AI label note name it
  zip: string; // the end of the ZIP's file name
  how: string; // one line: what to paste and what to attach
  limit: string;
  site: string; // the page Open goes to
  best: string; // what it is good at, a few words for the platform card
}
const REFS = "Add the pictures as reference images in order, Image 1 first, then paste the prompt. Set the same length and shape.";
const FIRST = "Upload Image 1 as the start picture, add the others as references if the site takes them, then paste the prompt. Set the same length and shape.";
const costs = (name: string) => `${name} spends credits for every clip. Try one first and check the cost there.`;
export const FILM_TOOLS: FilmToolInfo[] = [
  { id: "meta", name: "Meta Muse", short: "Muse", made: "Meta AI", zip: "muse", how: "Attach the pictures in order, Image 1 first, then paste the prompt.", limit: "Muse limits how many clips you can make. Try one first.", site: "https://www.meta.ai/", best: "Free clips with a Meta account" },
  { id: "higgsfield", name: "Higgsfield", short: "Higgsfield", made: "Higgsfield", zip: "higgsfield", how: REFS, limit: costs("Higgsfield"), site: "https://higgsfield.ai/", best: "Many video models in one place" },
  { id: "chatgpt", name: "ChatGPT", short: "ChatGPT", made: "ChatGPT", zip: "everything", how: "Attach the pictures in order, Image 1 first, then paste the prompt.", limit: "ChatGPT can make clips only if your account has a video app connected. If not, it checks the story and improves the prompts, and you film them in Muse or Higgsfield.", site: "https://chatgpt.com/", best: "Checks the story and the prompts" },
  { id: "kling", name: "Kling AI", short: "Kling", made: "Kling AI", zip: "kling", how: REFS, limit: costs("Kling"), site: "https://app.klingai.com/global/", best: "People who keep the same face" },
  { id: "openart", name: "OpenArt", short: "OpenArt", made: "OpenArt", zip: "openart", how: REFS, limit: costs("OpenArt"), site: "https://openart.ai/", best: "Consistent characters, many models" },
  { id: "akool", name: "Akool", short: "Akool", made: "Akool", zip: "akool", how: FIRST, limit: costs("Akool"), site: "https://akool.com/", best: "Picture to video, talking faces" },
  { id: "heygen", name: "HeyGen", short: "HeyGen", made: "HeyGen", zip: "heygen", how: "Use it for shots where one person speaks to the camera: choose or make the presenter from the character's picture, then paste the spoken words from the prompt's AUDIO line.", limit: "HeyGen makes presenter clips, not action shots. Film the other shots in another tool.", site: "https://app.heygen.com/", best: "A person speaking to the camera" },
  { id: "runway", name: "Runway", short: "Runway", made: "Runway", zip: "runway", how: FIRST, limit: costs("Runway"), site: "https://app.runwayml.com/", best: "Camera moves and film look" },
  { id: "luma", name: "Luma Dream Machine", short: "Luma", made: "Luma Dream Machine", zip: "luma", how: FIRST, limit: costs("Luma"), site: "https://lumalabs.ai/dream-machine", best: "Smooth motion from one picture" },
  { id: "pika", name: "Pika", short: "Pika", made: "Pika", zip: "pika", how: FIRST, limit: costs("Pika"), site: "https://pika.art/", best: "Quick, playful clips" },
  { id: "hailuo", name: "Hailuo (MiniMax)", short: "Hailuo", made: "Hailuo AI", zip: "hailuo", how: FIRST, limit: costs("Hailuo"), site: "https://hailuoai.video/", best: "Expressive faces and acting" },
  { id: "veo", name: "Google Flow (Veo)", short: "Flow", made: "Google Veo", zip: "veo", how: REFS, limit: "Flow needs a Google AI plan and spends its credits for every clip. Try one first.", site: "https://labs.google/fx/tools/flow", best: "Clips with speech and sound" },
  { id: "pixverse", name: "PixVerse", short: "PixVerse", made: "PixVerse", zip: "pixverse", how: FIRST, limit: costs("PixVerse"), site: "https://app.pixverse.ai/", best: "Fast clips and effects" },
  { id: "vidu", name: "Vidu", short: "Vidu", made: "Vidu", zip: "vidu", how: REFS, limit: costs("Vidu"), site: "https://www.vidu.com/", best: "Several reference pictures at once" },
  { id: "dreamina", name: "Dreamina (Seedance)", short: "Dreamina", made: "Dreamina", zip: "dreamina", how: REFS, limit: costs("Dreamina"), site: "https://dreamina.capcut.com/", best: "Seedance video from its maker" },
];
export const toolInfo = (id: unknown): FilmToolInfo => FILM_TOOLS.find((t) => t.id === id) ?? FILM_TOOLS[0];
/** The name written in the results for a clip added by hand. */
export const madeWith = (id: unknown): string => FILM_TOOLS.find((t) => t.id === id)?.made ?? (id === "gemini" ? "Gemini" : "Imported");
