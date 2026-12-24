// The second sample: "The Last Cup", a workplace drama about a job interview for a Sales Director.
// Same genre as the reference clip the user works from (someone is rude to a person who serves, and
// that person turns out to decide the job); the story, people, company and lines here are original.
// All six episodes are complete: beats, script, shots, storyboard and prompts.
import type { ArcEpisode, Beat, Character, Continuity, Script, Series, Shot, StoryboardPanel } from "../shared/types";

export const INTERVIEW_ID = "the-last-cup";

const ch = (id: string, role: Character["role"], name: string, want: string, obstacle: string, flaw: string, look: string, noun: string, identity: string[], first_line: string, direction: string): Character => ({
  id, role, name, want, obstacle, flaw, look, noun, identity, first_line, aliases: [], reference_image: "", voice: { direction },
});

export const interviewSeries = (base: Series): Series => ({
  ...base,
  id: INTERVIEW_ID,
  title: "The Last Cup",
  client: "Larkspan Coffee (fictional coffee supplier, Singapore)",
  genre: "Workplace drama, hidden identity",
  brief: `SERIES BRIEF: THE LAST CUP
Three people apply for one job: Sales Director at Larkspan Coffee, a fictional coffee supplier in Singapore.
In the lobby, the favourite insults the woman who pours the coffee. The woman who pours the coffee owns the company.

Genre: workplace drama with a hidden identity. The pleasure is watching someone powerful being underestimated, and someone proud being seen.
Six vertical episodes of 60 seconds. Each one opens on a cup or a hand, turns on one new fact and ends on a question.

RULES
1. Nobody is hit, humiliated for laughs or shouted down. The interview is the fight.
2. The founder never changes out of her apron. The room changes around her.
3. No real people, companies or brands.
4. Everything is AI-generated: switch on each platform's AI label when you publish.`,
  fictional_note: "Fiction: Larkspan Coffee, every person and every event in The Last Cup are invented.",
  logline: {
    text: "When the biggest job of her career opens, a saleswoman who only sees job titles must win the Sales Director post by Friday, or lose the home her mother lives in.",
    event: "the biggest job of her career opens",
    lead: "a saleswoman who only sees job titles",
    goal: "win the Sales Director post by Friday",
    loss: "the home her mother lives in",
  },
  series_question: "Can Rachel win the job after insulting the woman who decides it?",
  format: { ...base.format, series_title: "The Last Cup", convention_i_keep: "every episode ends on an open question", convention_i_break: "no grand outfit change at the reveal: the founder keeps her apron on" },
  characters: [
    ch("rachel", "lead", "Rachel Seah", "the Sales Director post, and the pay that saves her mother's home", "the woman she insulted decides who gets it", "sells to titles, not people: she looks past anyone who cannot sign",
      "a mid-30s Singaporean Chinese woman, sleek high bun, emerald green blazer over a black top, black tailored trousers, black heels, gold hoop earrings", "woman", ["sleek high bun", "emerald green blazer", "gold hoop earrings"], "Eleven years of targets. That chair is mine.", "Woman, mid-thirties, Singapore English, crisp, fast, used to winning"),
    ch("marcus", "opponent", "Marcus Thio", "the same job, before anyone reads his old accounts", "an old ledger shows what he did the last time he worked here", "believes everyone has a price because he does",
      "an early-40s Singaporean Chinese man, slicked-back black hair, charcoal three-piece suit, burgundy tie, white shirt, polished black shoes", "man", ["slicked-back black hair", "charcoal three-piece suit", "burgundy tie"], "Kindness. Cute. That's one candidate gone.", "Man, early forties, smooth, amused, never hurries"),
    ch("daniel", "ally", "Daniel Ong", "a first real chance, and money for his father's hospital bill", "he has already taken money from Marcus", "stays quiet when he should speak",
      "a late-20s Singaporean Chinese man, messy short black hair, round glasses, light grey shirt, dark blue trousers, brown canvas satchel across the body, brown shoes", "man", ["messy short black hair", "round glasses", "light grey shirt", "brown canvas satchel"], "Go and sit, auntie. I've got this.", "Man, late twenties, gentle, a little unsure"),
    ch("mdm-goh", "other", "Goh Siew Lan", "someone who will treat her customers as people", "she once signed away a customer without reading the name", "trusts numbers she has not looked behind",
      "a mid-60s Singaporean Chinese woman, silver hair in a low bun, navy apron over a white blouse, small jade brooch on the apron, black trousers, flat black shoes", "woman", ["silver hair in a low bun", "navy apron", "small jade brooch"], "We have met. You told me what I do.", "Woman, mid-sixties, calm, low, every word chosen"),
  ],
  locations: [
    { id: "lobby", name: "Office lobby", description: "Empty modern office lobby in the morning: cream stone floor, a wooden coffee trolley with white cups, low green armchairs, tall windows, a plain wall", lighting: "soft morning daylight from tall windows on the left, warm ceiling glow", keywords: ["lobby", "trolley", "armchair"], backplate: "" },
    { id: "boardroom", name: "Boardroom", description: "Empty boardroom high above the city in the daytime: long dark wooden table, black chairs, one high-backed leather chair at the far end, floor-to-ceiling windows", lighting: "cool daylight from the tall windows behind the high-backed chair, warm wall lamps at the sides", keywords: ["boardroom"], backplate: "" },
    { id: "coffee-stall", name: "Coffee stall", description: "Closed old-style coffee stall in an empty hawker centre at night: steel counter, stacked cups, a cloth coffee filter, a half-raised metal shutter, a bare wall", lighting: "one bare bulb over the counter, deep blue night behind", keywords: ["stall", "hawker"], backplate: "" },
    { id: "pantry", name: "Office pantry", description: "Empty small office pantry at night: white tiles, a steel sink, a coffee pot on a warmer, a narrow wooden table, one window", lighting: "a warm lamp over the sink, cool city light through the window", keywords: ["pantry", "sink"], backplate: "" },
  ],
  style: { look: "photorealistic cinematic drama, natural skin, shallow depth of field, muted warm colours, restrained acting", avoid: "readable text, logos, subtitles, distorted hands, camera shake" },
  created: "2026-12-24",
});

interface Draft {
  arc: [title: string, hook: string, turn: string, cliffhanger: string, stakes: number, question: string];
  beats: [end: number, what: string, purpose: string][]; // hook, setup, turn, escalation, cliffhanger
  lines: [at: number, kind: "VO" | "DIALOGUE" | "END CARD", speaker: string, text: string][];
  shots: [end: number, framing: string, subject: string, action: string, location: string, sound: string, coverage: Shot["coverage"], character: string, composition: string, camera: string, mood: string][];
}
const CARD: Draft["shots"][number] = [60, "insert", "black end card with the episode tag", "the tag fades in", "", "silence", "editor", "", "Black frame, the words in the middle third", "static", "a held breath"];

const EPISODES: Draft[] = [
  {
    arc: ["One Cup", "Hot coffee splashes across an emerald green sleeve", "Daniel gives up his place in the queue to help the woman Rachel shouted at", "The chair at the head of the boardroom turns: the coffee lady is sitting in it, apron still on", 1, "Who did Rachel just insult?"],
    beats: [[3, "Coffee splashes across Rachel's sleeve", "an accident that shows who she is"], [19, "Rachel humiliates the coffee lady and refuses her help", "her flaw, in her own words"], [36, "Daniel kneels to help and risks being late; Marcus laughs at him", "a second way to behave, and what it costs"], [46, "Rachel waits in the boardroom, sure of the job", "she has the furthest to fall"], [60, "The high-backed chair turns: the coffee lady", "the question is who she insulted"]],
    lines: [[4, "DIALOGUE", "Rachel", "Do you know what this jacket cost?"], [7, "DIALOGUE", "Rachel", "You pour coffee. That is all you do."], [12, "DIALOGUE", "Goh Siew Lan", "I am sorry, miss. Let me help."], [15, "DIALOGUE", "Rachel", "Don't touch me. I have an interview."], [20, "DIALOGUE", "Daniel", "Go and sit, auntie. I've got this."], [24, "DIALOGUE", "Goh Siew Lan", "You will be late."], [30, "DIALOGUE", "Marcus", "Kindness. Cute. That's one candidate gone."], [38, "VO", "Rachel", "Eleven years of targets. That chair is mine."], [48, "DIALOGUE", "Goh Siew Lan", "We have met. You told me what I do."], [56, "END CARD", "typed in the editor", "EP 2 · TOMORROW 8PM"]],
    shots: [
      [3, "ECU", "an emerald green sleeve beside a white coffee cup", "hot coffee splashes across the sleeve", "Office lobby", "SFX splash, a sharp breath", "generate", "rachel", "Sleeve fills the frame, cup tipping at the lower edge, coffee landing on the green cloth, blurred stone floor behind", "static, very close", "bright morning, sudden"],
      [11, "MCU", "Rachel in the lobby, a dark wet coffee stain on the sleeve of her blazer", "she snaps at someone just off camera", "Office lobby", "DIALOGUE Rachel, lobby hum", "generate", "rachel", "Rachel centre, stained sleeve raised in front of her, eyeline down to frame right, tall windows soft behind her", "slow push-in, eye level", "polished, cold"],
      [19, "MS", "Goh Siew Lan beside the coffee trolley", "she holds out a clean folded cloth", "Office lobby", "DIALOGUE Goh Siew Lan, Rachel off screen", "generate", "mdm-goh", "She stands left of centre, trolley in the foreground, the cloth held towards the camera", "static, slightly high angle", "quiet, exposed"],
      [28, "MS", "Daniel on one knee beside fallen white cups", "he gathers the cups into his hands", "Office lobby", "DIALOGUE Daniel, cups scraping", "generate", "daniel", "Daniel low in the middle of the frame, cups scattered in front, trolley wheel at the edge", "static, low angle", "warm, unhurried"],
      [36, "CU", "Marcus in a green lobby armchair", "he smiles to himself", "Office lobby armchair", "DIALOGUE Marcus", "generate", "marcus", "Face in the upper third, armchair wing framing one side, lobby blurred", "static, eye level", "amused, predatory"],
      [46, "MS", "Rachel standing alone at the long boardroom table", "she pulls her cuff down over the stain", "Boardroom", "VO Rachel, air conditioning", "generate", "rachel", "Rachel in the foreground, the long table leading to a high-backed chair facing away", "slow push-in past her shoulder line", "cool, expectant"],
      [55, "MS", "Goh Siew Lan seated in the high-backed leather chair, navy apron still on", "the chair turns to face the camera", "Boardroom", "DIALOGUE Goh Siew Lan, chair creak", "generate", "mdm-goh", "She sits dead centre, city windows behind, hands folded on the dark table", "static, level with her eyes", "still, absolute authority"],
      CARD,
    ],
  },
  {
    arc: ["Three Folders", "A coffee-stained cloth is laid on the boardroom table", "Instead of sending Rachel away, the founder gives all three the same test: win back one lost customer by Friday", "Rachel opens her folder: the lost customer is her own mother's coffee stall", 2, "Why did Rachel's mother stop buying from Larkspan?"],
    beats: [[3, "The stained cloth is laid on the table", "the insult comes back as evidence"], [20, "Rachel tries to explain; the founder tells them why she still pours", "the rule of this company"], [36, "Three folders: three lost customers, back by Friday", "the job becomes a test nobody planned for"], [51, "Daniel asks the right question; Rachel opens her folder", "her confidence cracks"], [60, "The customer is her mother's stall", "the secret she hides is now her assignment"]],
    lines: [[4, "DIALOGUE", "Rachel", "I didn't know who you were."], [8, "DIALOGUE", "Goh Siew Lan", "That is the problem, Miss Seah."], [12, "DIALOGUE", "Goh Siew Lan", "I started with one coffee cart."], [16, "DIALOGUE", "Goh Siew Lan", "I still pour, so I hear how people speak."], [21, "DIALOGUE", "Goh Siew Lan", "Three customers left us. Bring yours back by Friday."], [30, "DIALOGUE", "Marcus", "Friday? I'll need an hour."], [37, "DIALOGUE", "Daniel", "What if the customer was right to leave?"], [46, "VO", "Rachel", "No. Not this one."], [52, "VO", "Rachel", "That's my mother's stall."], [57, "END CARD", "typed in the editor", "EP 3 · TOMORROW 8PM"]],
    shots: [
      [3, "ECU", "a folded white cloth with a brown coffee stain under an older woman's hand", "the hand lays the cloth on the dark table", "Boardroom", "SFX cloth on wood", "generate", "mdm-goh", "Hand and cloth fill the lower half, table edge running diagonally", "static, close, from above", "hushed, accusing"],
      [11, "CU", "Rachel at the boardroom table, colour gone from her face", "she lowers her eyes to the cloth", "Boardroom", "DIALOGUE Rachel, Goh Siew Lan off screen", "generate", "rachel", "Face in the upper third, dark chairs soft behind", "static, eye level", "cold window light, shame"],
      [20, "MS", "Goh Siew Lan at the head of the boardroom table", "she folds her hands", "Boardroom", "DIALOGUE Goh Siew Lan", "generate", "mdm-goh", "Centred at the far end of the table, windows behind, empty chairs leading in", "very slow push-in", "calm, weighty"],
      [29, "MCU", "Goh Siew Lan with three plain closed folders in front of her", "she pushes the folders forward", "Boardroom", "DIALOGUE Goh Siew Lan, folders sliding", "generate", "mdm-goh", "Folders large in the foreground, her face above them", "static, slightly low", "a challenge set down"],
      [36, "MCU", "Marcus leaning back in a boardroom chair", "he straightens his burgundy tie", "Boardroom", "DIALOGUE Marcus", "generate", "marcus", "Marcus right of centre, empty chair beside him, wall lamp glowing", "static, eye level", "smug, warm light"],
      [43, "MS", "Daniel at the far side of the boardroom table", "he holds the closed folder against his chest", "Boardroom", "DIALOGUE Daniel", "generate", "daniel", "Daniel small in the frame, long table between him and the camera", "static, eye level", "earnest, exposed"],
      [51, "CU", "Rachel alone by the boardroom window, an open folder in her hands", "her eyes stop moving", "Boardroom", "VO Rachel, paper", "generate", "rachel", "Face in the upper third, folder edge at the bottom of the frame, city blurred", "slow push-in", "cool, breath held"],
      [60, "insert", "customer file with a typed name: SEAH KOPI", "slow push-in on a photo of a closed coffee stall", "Coffee stall", "VO Rachel, then silence", "editor", "", "A closed stall under one bulb, clear dark space in the middle for the typed name", "slow push-in", "lonely, night blue"],
    ],
  },
  {
    arc: ["The Stall", "A rusted shutter rolls up on a stall nobody has opened in a year", "The old ledger shows Larkspan cut the stall's credit, and Marcus ran that account", "Marcus steps out of the dark: her silence for his", 3, "What will Marcus's silence cost Rachel?"],
    beats: [[3, "The shutter rolls up", "a place she swore she had left"], [20, "Rachel admits the lie she tells about her family, and calls her mother", "what she is ashamed of"], [36, "The ledger names the account manager: Marcus", "the rival is the reason"], [45, "Marcus steps out of the dark", "he knew where she would come"], [60, "He offers a trade: her silence for his", "now the secret has a price"]],
    lines: [[4, "VO", "Rachel", "I told everyone my parents were in property."], [8, "VO", "Rachel", "My mother poured coffee here for thirty years."], [13, "DIALOGUE", "Rachel", "Ma, why did you stop buying from them?"], [16, "DIALOGUE", "Rachel's mother, on the phone", "They stopped my credit. One letter. No call."], [31, "DIALOGUE", "Rachel", "Marcus. He used to work for Larkspan."], [38, "DIALOGUE", "Marcus", "Careful with old books. They say where you're from."], [47, "DIALOGUE", "Marcus", "You stay quiet about me. I stay quiet about her."], [56, "END CARD", "typed in the editor", "EP 4 · TOMORROW 8PM"]],
    shots: [
      [3, "ECU", "a hand and an emerald green sleeve on a rusted shutter handle", "the shutter rolls upward", "Coffee stall", "SFX metal shutter", "generate", "rachel", "Hand at the lower third, rusted slats rising past the lens, dark beyond", "static, low", "night, first light spilling in"],
      [12, "MCU", "Rachel behind the counter of the dark coffee stall", "she wipes dust from the steel counter with her palm", "Coffee stall", "VO Rachel, a bulb buzzing", "generate", "rachel", "Rachel behind the counter, stacked cups in the foreground, bulb above her", "slow push-in", "dusty gold on deep blue"],
      [20, "CU", "Rachel at the coffee stall, phone at her ear", "she closes her eyes", "Coffee stall", "DIALOGUE Rachel, her mother's voice on the line", "generate", "rachel", "Face in the upper third, phone hand on one side, night behind", "static, eye level", "tender, tired"],
      [29, "insert", "open account ledger with a typed line: ACCOUNT MANAGER · M. THIO", "slow push-in on the page", "Coffee stall", "SFX a page turning", "editor", "", "An open old ledger on a steel counter, one clear line left empty for the typed words", "slow push-in from above", "one hard pool of light"],
      [36, "CU", "Rachel at the coffee stall counter", "she lifts her head from the ledger", "Coffee stall", "DIALOGUE Rachel", "generate", "rachel", "Face in the upper third, lit from above, ledger out of focus at the bottom", "static, eye level", "a cold realisation"],
      [45, "MS", "Marcus at the edge of the coffee stall light", "he steps forward out of the dark", "Coffee stall", "DIALOGUE Marcus, slow footsteps", "generate", "marcus", "Marcus full in the frame, half his face lit, empty hawker tables behind", "static, slightly low", "menace without hurry"],
      [55, "MCU", "Marcus leaning on the coffee stall counter", "he turns one empty cup upside down", "Coffee stall", "DIALOGUE Marcus, cup on steel", "generate", "marcus", "Cup large in the foreground, Marcus behind it, bulb between them", "slow push-in", "a deal closing"],
      CARD,
    ],
  },
  {
    arc: ["The Envelope", "A sealed envelope slides across a steel counter", "Daniel admits he has already taken Marcus's money", "The letter that ruined her mother was signed by the founder herself", 4, "Did Goh Siew Lan ruin Rachel's mother?"],
    beats: [[3, "An envelope slides across the counter", "temptation, in one move"], [20, "Marcus offers six months of the home loan; Rachel pushes it back", "the old Rachel would have taken it"], [36, "Daniel confesses that he took his; Rachel pours him a coffee", "the kind one failed, and the proud one serves"], [45, "Daniel gives her the letter Marcus told him to destroy", "he chooses a side"], [60, "The signature belongs to Goh Siew Lan", "the judge is guilty too"]],
    lines: [[4, "DIALOGUE", "Marcus", "Six months of your mother's home loan."], [8, "DIALOGUE", "Marcus", "Withdraw tonight."], [13, "DIALOGUE", "Rachel", "No. She'd ask me where it came from."], [21, "DIALOGUE", "Daniel", "He paid me too. I took it."], [24, "DIALOGUE", "Daniel", "My father's in hospital."], [30, "DIALOGUE", "Rachel", "Sit down. Have you eaten?"], [37, "DIALOGUE", "Daniel", "He told me to shred this. It's to your mother."], [47, "VO", "Rachel", "That isn't Marcus's signature."], [54, "DIALOGUE", "Rachel", "It's hers."], [57, "END CARD", "typed in the editor", "EP 5 · TOMORROW 8PM"]],
    shots: [
      [3, "ECU", "a man's hand in a charcoal suit sleeve on a sealed white envelope", "the hand slides the envelope across the steel counter", "Coffee stall", "SFX paper on steel", "generate", "marcus", "Envelope moving towards the camera, hand behind it, everything else dark", "static, counter level", "secret, hard light"],
      [11, "MCU", "Marcus across the coffee stall counter", "he tilts his head and waits", "Coffee stall", "DIALOGUE Marcus", "generate", "marcus", "Face in the upper third, bulb just out of frame, steel shine below", "slow push-in", "smooth, airless"],
      [20, "CU", "Rachel at the coffee stall counter, a sealed white envelope under her fingers", "she pushes the envelope away", "Coffee stall", "DIALOGUE Rachel", "generate", "rachel", "Face in the upper third, the envelope sliding out of the bottom of the frame", "static, eye level", "fear turning to resolve"],
      [29, "MS", "Daniel at the pantry sink, head down", "he grips the edge of the sink", "Office pantry", "DIALOGUE Daniel, a tap dripping", "generate", "daniel", "Daniel side-on at the sink, lamp above, dark window behind", "static, eye level", "late, guilty"],
      [36, "MCU", "Rachel at the pantry coffee pot", "she pours coffee into a white cup", "Office pantry", "DIALOGUE Rachel, coffee pouring", "generate", "rachel", "Rachel left of centre, steam rising through the lamp light, cup in the foreground", "static, eye level", "the first warm frame she has had"],
      [45, "MS", "Daniel at the narrow pantry table", "he draws a folded letter out of the satchel", "Office pantry", "DIALOGUE Daniel, canvas and paper", "generate", "daniel", "Daniel seated, satchel on the table, letter held out towards the camera", "static, slightly high", "a weight put down"],
      [53, "insert", "folded letter with a typed name under the signature: GOH SIEW LAN", "slow push-in on the lower half of the letter", "Office pantry", "VO Rachel", "editor", "", "A creased letter on a wooden table, the lower third left empty for the typed name", "slow push-in from above", "one lamp, no mercy"],
      [60, "CU", "Rachel at the pantry table", "her eyes lift from the letter", "Office pantry", "DIALOGUE Rachel, silence, end card", "imply", "rachel", "Face in the upper third, lamp on one side, cold window on the other", "static, held", "betrayal, very still"],
    ],
  },
  {
    arc: ["Friday", "Coffee rises over the rim of a white cup and keeps coming", "The founder admits she signed the letter without reading the name on it", "Marcus tells the room that Rachel lied about her family", 5, "Will one lie cost Rachel everything?"],
    beats: [[3, "Coffee overflows a white cup", "something held in for too long"], [20, "Rachel confronts the founder, who admits she never read the name", "the judge has the same flaw"], [28, "Rachel sees her own cruelty in it", "she stops being right and starts being honest"], [44, "Marcus moves first and exposes her family", "honesty has arrived a minute late"], [60, "The founder asks her if it is true", "everything rests on one answer"]],
    lines: [[4, "DIALOGUE", "Rachel", "You signed my mother's letter."], [8, "DIALOGUE", "Rachel", "Did you even read her name?"], [12, "DIALOGUE", "Goh Siew Lan", "I saw a number, and I signed."], [16, "DIALOGUE", "Goh Siew Lan", "I never asked who she was."], [21, "DIALOGUE", "Rachel", "I did the same to you. In the lobby."], [29, "DIALOGUE", "Marcus", "It's Friday. Shall we all be honest?"], [36, "DIALOGUE", "Marcus", "She wrote that her parents are in property."], [40, "DIALOGUE", "Marcus", "Her mother sold coffee."], [46, "DIALOGUE", "Goh Siew Lan", "Miss Seah. Is that true?"], [57, "END CARD", "typed in the editor", "FINAL EPISODE · TOMORROW 8PM"]],
    shots: [
      [3, "ECU", "a white cup on the pantry table, an emerald green sleeve holding a coffee pot above it", "coffee rises over the rim of the cup", "Office pantry", "SFX pouring that does not stop", "generate", "rachel", "Cup centred and huge, coffee domed at the rim, saucer flooding", "static, table level", "tense, beautiful, wrong"],
      [11, "MCU", "Rachel standing at the pantry table", "she sets the coffee pot down hard", "Office pantry", "DIALOGUE Rachel, pot on wood", "generate", "rachel", "Rachel above the camera, lamp behind her shoulder", "static, slightly low", "anger under control"],
      [20, "CU", "Goh Siew Lan seated in the pantry", "she touches the jade brooch on her apron", "Office pantry", "DIALOGUE Goh Siew Lan", "generate", "mdm-goh", "Face in the upper third, brooch and fingers at the lower edge", "very slow push-in", "regret, warm lamp"],
      [28, "CU", "Rachel in the pantry, lamp light on one side of her face", "her shoulders drop", "Office pantry", "DIALOGUE Rachel", "generate", "rachel", "Face in the upper third, dark window behind with city lights", "static, eye level", "the fight goes out of her"],
      [35, "WS", "Marcus in the bright boardroom", "he walks to the head of the table", "Boardroom", "DIALOGUE Marcus, footsteps", "generate", "marcus", "Marcus full length, table running away from the camera, windows blazing", "slow track beside the table", "crisp daylight, a performance"],
      [44, "MS", "Marcus at the head of the boardroom table, a sheet of paper in his hand", "he drops the paper on the table", "Boardroom", "DIALOGUE Marcus, paper on wood", "generate", "marcus", "Marcus centre, paper falling into the foreground", "static, slightly low", "cruel, neat"],
      [53, "CU", "Goh Siew Lan at the boardroom table", "she turns her head towards the window side", "Boardroom", "DIALOGUE Goh Siew Lan", "generate", "mdm-goh", "Face in the upper third, high-backed chair behind, city soft", "static, eye level", "a judge who hopes"],
      [60, "CU", "Rachel at the boardroom table", "her lips part to answer", "Boardroom", "room tone, silence, end card", "imply", "rachel", "Face in the upper third, every chair around her out of focus", "slow push-in, held", "one breath before the truth"],
    ],
  },
  {
    arc: ["The Last Cup", "Two hands tear a job application down the middle", "Rachel tells the truth about her mother, and brings the stall back with an apology", "A new candidate snaps his fingers at Rachel behind the coffee trolley", 5, "What will Rachel say to him?"],
    beats: [[3, "Rachel tears up her own application", "she ends the lie before it can end her"], [20, "She tells the truth, and puts her mother's order on the table", "she wins the customer by saying sorry"], [28, "The founder shows Marcus the door", "the price he named is his own"], [46, "The job is hers, on one condition: on Mondays, she pours", "the answer to the series question"], [60, "Behind the trolley, someone snaps his fingers at her", "the test begins again, from the other side"]],
    lines: [[4, "DIALOGUE", "Rachel", "It's true. She poured coffee for thirty years."], [8, "DIALOGUE", "Rachel", "I was ashamed. She never was."], [13, "DIALOGUE", "Rachel", "She'll buy from you again. I said sorry first."], [21, "DIALOGUE", "Goh Siew Lan", "Mr Thio. The door is behind you."], [29, "DIALOGUE", "Goh Siew Lan", "The job is yours. One condition."], [33, "DIALOGUE", "Goh Siew Lan", "On Mondays, you pour."], [38, "VO", "Rachel", "Daniel looks after our customers now. He asks better questions."], [48, "DIALOGUE", "New candidate, off screen", "You. Coffee. I'm here for the big job."], [55, "END CARD", "typed in the editor", "How you treat the person pouring the coffee is the interview."]],
    shots: [
      [3, "ECU", "two hands in emerald green sleeves holding a blank sheet of paper", "the hands tear the paper down the middle", "Boardroom", "SFX paper tearing", "generate", "rachel", "Hands and paper fill the frame, table blurred below", "static, close", "sharp daylight, release"],
      [12, "MCU", "Rachel standing at the boardroom table", "she lifts her chin and speaks plainly", "Boardroom", "DIALOGUE Rachel", "generate", "rachel", "Rachel centre, windows behind, torn paper on the table in front", "slow push-in", "open, unguarded"],
      [20, "MS", "Rachel at the boardroom table with a small plain coffee sack", "she sets the sack on the table", "Boardroom", "DIALOGUE Rachel, sack on wood", "generate", "rachel", "Sack in the foreground, Rachel behind it, long table to either side", "static, eye level", "simple, proud"],
      [28, "MCU", "Marcus at the boardroom door", "he looks down at the floor", "Boardroom", "DIALOGUE Goh Siew Lan off screen, a door latch", "generate", "marcus", "Marcus at the edge of the frame, open doorway bright behind him", "static, eye level", "cold, finished"],
      [37, "CU", "Goh Siew Lan at the head of the boardroom table, an empty white cup in her hand", "she holds the cup out towards the camera", "Boardroom", "DIALOGUE Goh Siew Lan", "generate", "mdm-goh", "Cup large and soft in the foreground, her face sharp above it", "static, eye level", "dry humour, warmth"],
      [46, "MS", "Rachel behind the wooden coffee trolley in the lobby", "she pours coffee into a white cup", "Office lobby", "VO Rachel, morning lobby, coffee pouring", "generate", "rachel", "Trolley across the lower third, Rachel behind it, tall windows glowing", "slow push-in", "a new morning"],
      [54, "CU", "Rachel behind the coffee trolley", "her eyes lift towards a voice off camera", "Office lobby", "SFX finger snap, DIALOGUE new candidate off screen", "generate", "rachel", "Face in the upper third, steam rising through the light, a small smile starting", "static, held", "she knows exactly who he is"],
      [60, "insert", "black end card with the closing line", "the line fades in", "", "silence", "editor", "", "Black frame, the line in the middle third", "static", "quiet"],
    ],
  },
];

export const interviewArc = (): ArcEpisode[] =>
  EPISODES.map(({ arc: [title, hook, turn, cliffhanger, stakes, open_question] }, i) => ({
    n: i + 1, title, hook, turn, cliffhanger, stakes, open_question, status: "scripted",
    payoff: i === EPISODES.length - 1 ? "Rachel stops hiding where she comes from, wins her mother's stall back with an apology, and gets the job on one condition: on Mondays she pours the coffee." : "",
  }));

export function interviewEpisode(n: number): { beats: Beat[]; script: Script; shots: Shot[]; storyboard: StoryboardPanel[] } {
  const e = EPISODES[n - 1];
  const from = (rows: { 0: number }[], i: number) => (i ? rows[i - 1][0] : 0);
  return {
    beats: e.beats.map(([end_sec, what_happens, purpose], i) => ({ beat: ["hook", "setup", "turn", "escalation", "cliffhanger"][i], start_sec: from(e.beats, i), end_sec, what_happens, purpose })),
    script: { title: `THE LAST CUP · EPISODE ${n} · ${e.arc[0].toUpperCase()}`, lines: e.lines.map(([time_sec, kind, speaker, text]) => ({ time_sec, kind, speaker, text })) },
    shots: e.shots.map(([end_sec, framing, subject, action, location, sound, coverage, character], i) => ({ shot: i + 1, start_sec: from(e.shots, i), end_sec, framing, subject, action, location, sound, coverage, character })),
    storyboard: e.shots.map(([, , , , , , , , composition, camera, mood], i) => ({ shot: i + 1, composition, camera, mood, image: "" })),
  };
}
export const INTERVIEW_COUNT = EPISODES.length;

export const interviewContinuity = (): Pick<Continuity, "facts" | "states"> => ({
  facts: [
    { id: "friday", text: "The Sales Director is chosen on Friday", established: 2, retired: 6 },
    { id: "founder", text: "Goh Siew Lan, who pours the coffee, founded and owns Larkspan Coffee", established: 1, retired: null },
    { id: "stall", text: "Rachel's lost customer is her own mother's coffee stall, closed for a year", established: 2, retired: 6 },
    { id: "lie", text: "Rachel wrote that her parents are in property; her mother poured coffee for thirty years", established: 3, retired: 6 },
    { id: "marcus-account", text: "Marcus used to work for Larkspan and ran the stall's account", established: 3, retired: null },
    { id: "bribe", text: "Daniel took money from Marcus", established: 4, retired: null },
    { id: "letter", text: "Goh Siew Lan signed the letter that cut the stall's credit, without reading the name", established: 4, retired: null },
  ],
  states: {
    rachel: [
      { episode: 1, knows: "the coffee lady is the founder", has: "a coffee stain on her sleeve", stance: "contempt for anyone who serves", look_change: "" },
      { episode: 3, knows: "Marcus ran her mother's account", has: "the stall's old ledger", stance: "afraid of Marcus, softening towards Daniel", look_change: "" },
      { episode: 5, knows: "the founder signed without reading", has: "the letter", stance: "sees her own cruelty in the founder's mistake", look_change: "" },
    ],
    marcus: [{ episode: 3, knows: "where Rachel's mother worked", has: "money to buy the other two", stance: "threatens Rachel, uses Daniel", look_change: "" }],
    daniel: [{ episode: 4, knows: "who signed the letter", has: "nothing left to hide", stance: "trusts Rachel", look_change: "" }],
    "mdm-goh": [{ episode: 5, knows: "what her signature did", has: "a debt to Rachel's mother", stance: "hopes Rachel will tell the truth", look_change: "" }],
  },
});
