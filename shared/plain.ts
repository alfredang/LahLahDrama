// The rules keep the course's words, because its checkers and files use them. Learners read these instead.
const WORDS: [RegExp, string][] = [
  [/^[A-Z][A-Z -]* OK$/g, "All good"],
  [/^(\d+) rule\(s\) to fix$/g, "$1 to fix"],
  [/captions are burned in, inside the safe zone/g, "captions are part of the picture, inside the clear area"],
  [/inside the safe zone/g, "inside the clear area"],
  [/five beats in order: hook, setup, turn, escalation, cliffhanger/g, "five parts in order: first image, setup, surprise, trouble grows, ending"],
  [/a hook, a turn and a cliffhanger/g, "a first image, a surprise and an ending"],
  [/the turn lands/g, "the surprise comes"],
  [/two cliffhangers/g, "two endings"],
  [/cliffhanger/g, "ending"],
  [/coverage = editor/g, "made in the editor"],
  [/imply or editor/g, "suggested or made in the editor"],
  [/identity words/gi, "fixed look words"],
  [/logline/gi, "one-sentence story"],
  [/the arc has/g, "the plan has"],
  [/\bflat stretch longer than/g, "run longer than"],
  [/at one stakes level/g, "at the same tension"],
  [/highest stakes/g, "highest tension"],
  [/\bstakes are\b/g, "tension is"],
  [/\band never fall\b/g, "and never falls"],
  [/\bstakes fall\b/g, "tension falls"],
  [/\bbeats run\b/g, "parts run"],
  [/\bevery beat says\b/g, "every part says"],
  [/in the bible/g, "under Story and characters"],
  [/continuity fix/g, "matching fix (hair, clothes, props)"],
  [/the disclosure row is filled in/g, "the AI label note is filled in"],
  [/aspect_ratio/g, "shape"],
  [/episode_length_sec is 45 to 180/g, "each episode is 45 to 180 seconds"],
  [/episode_count is 5 to 100/g, "there are 5 to 100 episodes"],
  [/hook_deadline_sec is 3 or less/g, "the hook is on screen by second 3"],
  [/release_cadence names a pattern and a time/g, "the release plan names the days and a time"],
  [/pays off the series question/g, "answers the series question"],
  [/the payoff for/g, "the answer for"],
];
/** The five parts of an episode. */
export const PART_WORDS: Record<string, string> = { hook: "First image (hook)", setup: "Setup", turn: "Surprise (turn)", escalation: "Trouble grows (escalation)", cliffhanger: "Ending (cliffhanger)" };

export const plain = (text: string) => WORDS.reduce((t, [re, to]) => t.replace(re, to), text);

const NAMES: Record<string, string> = { "Series bible": "Story and characters", "Format sheet": "Episode settings", "Season arc": "Episode plan", "Beat sheet": "Outline", "Prompt log": "Results", "Edit decision list": "Edit list", Continuity: "Story so far" };
export const plainName = (name: string) => NAMES[name] ?? name;

/** What the short codes in the shot list mean. */
export const FRAMING_WORDS: Record<string, string> = { ECU: "Very close (ECU)", CU: "Face (CU)", MCU: "Head and chest (MCU)", MS: "Waist up (MS)", WS: "Whole scene (WS)", insert: "Object (insert)" };
export const framingWord = (code: string) => (FRAMING_WORDS[code] ?? code).replace(/ \(.*\)$/, "");
export const HOW_WORDS: Record<string, string> = { generate: "Film with AI", imply: "Suggest it", editor: "Make in the editor" };
