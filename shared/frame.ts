// The shape of the picture. Vertical 9:16 is the default (and what the course asks for); the other
// three are the shapes LahLah Video can open. Everything that draws, films or cuts reads it from here.
export interface Shape {
  id: string; // "9:16"
  words: string; // "vertical 9:16", as written in prompts
  label: string; // as shown in menus
  width: number;
  height: number;
}
export const SHAPES: Shape[] = [
  { id: "9:16", words: "vertical 9:16", label: "Vertical 9:16 (TikTok, Reels, Shorts)", width: 1080, height: 1920 },
  { id: "16:9", words: "landscape 16:9", label: "Landscape 16:9 (YouTube)", width: 1920, height: 1080 },
  { id: "1:1", words: "square 1:1", label: "Square 1:1", width: 1080, height: 1080 },
  { id: "4:5", words: "portrait 4:5", label: "Portrait 4:5 (Instagram feed)", width: 1080, height: 1350 },
];
const clean = (v: string | undefined) => (v ?? "").replace(/\s/g, "");
export const findShape = (aspect: string | undefined) => SHAPES.find((s) => s.id === clean(aspect));
/** The chosen shape, or vertical when the cell is empty or unknown. */
export const shapeOf = (aspect: string | undefined): Shape => findShape(aspect) ?? SHAPES[0];
export const resolutionOf = (s: Shape) => `${s.width}x${s.height}`;
