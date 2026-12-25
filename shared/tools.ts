// The three places a learner can film by hand. All three get the same prompt text and the same pictures.
export type FilmTool = "meta" | "higgsfield" | "chatgpt";
export interface FilmToolInfo {
  id: FilmTool;
  name: string;
  short: string; // on buttons: "Open Muse"
  made: string; // how results and the AI label note name it
  zip: string; // the end of the ZIP's file name
  how: string; // one line: what to paste and what to attach
  limit: string;
}
export const FILM_TOOLS: FilmToolInfo[] = [
  { id: "meta", name: "Meta Muse", short: "Muse", made: "Meta AI", zip: "muse", how: "Attach the pictures in order, Image 1 first, then paste the prompt.", limit: "Muse limits how many clips you can make. Try one first." },
  { id: "higgsfield", name: "Higgsfield", short: "Higgsfield", made: "Higgsfield", zip: "higgsfield", how: "Add the pictures as reference images in order, Image 1 first, then paste the prompt. Set the same length and shape.", limit: "Higgsfield spends credits for every clip. Try one first and check the cost there." },
  { id: "chatgpt", name: "ChatGPT", short: "ChatGPT", made: "ChatGPT", zip: "everything", how: "Attach the pictures in order, Image 1 first, then paste the prompt.", limit: "ChatGPT can make clips only if your account has a video app connected. If not, it checks the story and improves the prompts, and you film them in Muse or Higgsfield." },
];
export const toolInfo = (id: unknown): FilmToolInfo => FILM_TOOLS.find((t) => t.id === id) ?? FILM_TOOLS[0];
/** The name written in the results for a clip added by hand. */
export const madeWith = (id: unknown): string => FILM_TOOLS.find((t) => t.id === id)?.made ?? (id === "gemini" ? "Gemini" : "Imported");
