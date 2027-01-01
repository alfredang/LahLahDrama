// Genres a learner can start from, each with a few ready storylines ("scenarios"). Picking one only
// fills the Genre field and the storyline box: the writer still invents the people, places and episodes.
// Every scenario is original and fictional. `hue` colours the genre's tile (0 to 359).
export interface Genre {
  id: string;
  name: string;
  about: string; // what the viewer comes for, one line
  hue: number;
  scenarios: string[];
}

export const GENRES: Genre[] = [
  {
    id: "hidden-identity", name: "Hidden identity", about: "Someone powerful is mistaken for a nobody.", hue: 18,
    scenarios: [
      "A new cleaner at a law firm is the founder's daughter, sent to find out who is stealing from the clients before the firm is sold on Friday.",
      "The quiet intern everyone sends for coffee owns the building. She has thirty days to decide which manager to keep.",
      "A delivery rider returns a lost wallet to a hotel and is treated like dirt by the manager, who does not know the rider is tomorrow's inspector.",
    ],
  },
  {
    id: "revenge", name: "Revenge", about: "A wrong is paid back, one careful step at a time.", hue: 355,
    scenarios: [
      "Fired on her wedding day by her own fiance, a finance manager joins his biggest rival and has one quarter to take every client he stole from her.",
      "A chef whose recipes were stolen opens a stall right opposite the thief's restaurant, and starts serving the one dish he never learned to finish.",
      "Ten years after being framed at school, a woman comes back as the new principal. The three people who framed her now teach there.",
    ],
  },
  {
    id: "office-romance", name: "Office romance", about: "Two people who should not fall for each other do.", hue: 330,
    scenarios: [
      "Two rival managers are locked into one shared office for a merger. Only one job survives it, and they keep covering for each other.",
      "A new hire spills coffee on a stranger in the lift, then finds out he is the chief executive who must sign off her probation in ninety days.",
      "She wrote an angry anonymous review of her boss. He has been replying to it, kindly, for a month, and still does not know it is her.",
    ],
  },
  {
    id: "contract-marriage", name: "Contract marriage", about: "A deal on paper turns into something real.", hue: 312,
    scenarios: [
      "To keep her grandmother's flat she needs a husband by the end of the month. The only man who says yes is the lawyer trying to evict her.",
      "A one-year marriage contract has eleven rules. By month three they have broken nine, and his family arrives to check the other two.",
      "He needs a wife for a work visa, she needs a father on the school form. The teacher who interviews them is her former fiance.",
    ],
  },
  {
    id: "family-secret", name: "Family secret", about: "One hidden truth changes who everyone is.", hue: 36,
    scenarios: [
      "Clearing her late mother's flat, a nurse finds forty unsent letters to a man nobody in the family has ever named. The last one is dated last week.",
      "At the reading of a will, three siblings learn there is a fourth. She has been their family's helper for twenty years.",
      "A hawker's daughter comes home to save her father's stall and finds out who has been paying his rent for ten years.",
    ],
  },
  {
    id: "inheritance", name: "Inheritance battle", about: "Money shows what a family is really like.", hue: 48,
    scenarios: [
      "A grandmother leaves her bakery to whichever grandchild can run it at a profit for thirty days. The favourite has never baked anything.",
      "The will gives everything to the dog. The dog's carer is the granddaughter nobody invited to the funeral.",
      "Two cousins inherit half a shophouse each, with one condition: neither may sell unless both agree. They have not spoken in fifteen years.",
    ],
  },
  {
    id: "second-chance", name: "Second chance", about: "Someone wakes up with one more try at the day that ruined them.", hue: 262,
    scenarios: [
      "She dies the night her company is stolen from her and wakes up three years earlier, on the morning she signed the first paper.",
      "A failed musician wakes on the day of the audition he skipped twenty years ago, with everything he knows now and the same shaking hands.",
      "A mother gets the last week of her son's school year again, and this time she reads the messages she ignored.",
    ],
  },
  {
    id: "time-loop", name: "Time loop", about: "The same day repeats until one thing is done right.", hue: 244,
    scenarios: [
      "A wedding planner relives the same disastrous wedding day. Each loop she fixes one thing, and each loop something worse breaks.",
      "A bus driver repeats the 7:10 route. One passenger is different every time, and she is always crying.",
      "An exam invigilator is stuck in one two-hour paper until he works out which of forty students needs him to look away.",
    ],
  },
  {
    id: "mystery", name: "Mystery", about: "A question the viewer wants answered before the lead does.", hue: 205,
    scenarios: [
      "A night-shift security guard notices the same lift stops at an empty thirteenth floor at 3:07 every morning. Tonight someone gets out.",
      "A librarian finds a borrowed book returned forty years late, with a note inside that names her.",
      "Every Tuesday a parcel arrives for a tenant who moved out a year ago. The new tenant finally opens one.",
    ],
  },
  {
    id: "thriller", name: "Thriller", about: "A clock is running and someone is watching.", hue: 220,
    scenarios: [
      "A junior accountant finds one wrong number in the year-end file. By lunch her access is cut, and by evening her name is on the transfer.",
      "A rideshare driver picks up a passenger who gives an address that is the driver's own home.",
      "A mother gets a call from her daughter's phone. The voice is her daughter's, but her daughter is sitting beside her.",
    ],
  },
  {
    id: "crime", name: "Crime and detective", about: "One small clue, followed all the way.", hue: 198,
    scenarios: [
      "A retired policeman runs a key-cutting kiosk. A customer asks for a copy of a key he last saw at a crime scene thirty years ago.",
      "A rookie detective's first case is a stolen bicycle. The bicycle belongs to the witness in a trial that starts on Monday.",
      "A pawnshop owner is offered her own mother's missing ring by a polite young man who says it has always been in his family.",
    ],
  },
  {
    id: "legal", name: "Courtroom", about: "The truth has to be proven, not just known.", hue: 188,
    scenarios: [
      "A legal-aid lawyer defends a cleaner accused of theft. The only witness who can clear her is the lawyer's own estranged father.",
      "A small-claims case over a broken vase turns out to decide who owns a whole street.",
      "A first-year lawyer is handed the case nobody wants one day before trial, and finds the one page everyone missed.",
    ],
  },
  {
    id: "medical", name: "Medical", about: "Lives depend on choices made in minutes.", hue: 168,
    scenarios: [
      "A night-shift nurse is the only one who notices a patient's chart was changed after the doctor signed it.",
      "A young doctor's first patient on her first night is the teacher who told her she would never make it.",
      "A hospital porter who failed medical school keeps quietly catching the mistakes that the new consultant makes.",
    ],
  },
  {
    id: "school", name: "School and campus", about: "First rivalries, first loyalties, first courage.", hue: 88,
    scenarios: [
      "The top student is caught cheating on the day of the scholarship interview. The only one who knows she was set up is the boy ranked second.",
      "A shy transfer student joins the worst debate team in the district three weeks before the finals.",
      "A teacher's last class before retirement is the one every other teacher gave up on. They have one term to pass.",
    ],
  },
  {
    id: "rags-to-riches", name: "Rags to riches", about: "Someone with nothing builds something.", hue: 58,
    scenarios: [
      "A single mother sells nasi lemak from her kitchen window. A food critic's post brings a queue, a copycat, and an offer she should not take.",
      "A school dropout fixes phones at a night market. One repaired phone belongs to an investor who is about to lose everything.",
      "Laid off at fifty, a factory supervisor starts again as a trainee in the company that is run by his old apprentice.",
    ],
  },
  {
    id: "food", name: "Food and hawker", about: "A recipe carries a whole family inside it.", hue: 28,
    scenarios: [
      "Ah Ma left forty-one recipes and one missing page. Her granddaughter must work out the last dish before the stall's lease ends.",
      "Two neighbouring stalls have been at war over one customer queue for twenty years. Their children have just started dating.",
      "A fine-dining chef who lost her sense of taste goes home to her father's noodle stall, where she must cook by memory alone.",
    ],
  },
  {
    id: "supernatural", name: "Supernatural", about: "Something that should not be there wants something.", hue: 280,
    scenarios: [
      "A woman rents a cheap room and finds the previous tenant never left. The ghost will go, if she finishes one errand for him.",
      "A mortuary make-up artist hears her clients' last unsaid sentence. Tonight's client says the artist's own name.",
      "An old lift attendant can see how many days each passenger has left. A child steps in with the number one.",
    ],
  },
  {
    id: "horror", name: "Horror", about: "Dread that builds, and a door that should stay shut.", hue: 0,
    scenarios: [
      "A family moves into a flat where every mirror is covered. The youngest uncovers one, and her reflection is a moment late.",
      "A security guard watches a camera feed of an empty corridor. On the screen, someone is standing right behind his chair.",
      "A night tutor's new student only ever studies with the lights off, and answers questions a second before they are asked.",
    ],
  },
  {
    id: "fantasy", name: "Fantasy", about: "A small magic with a large price.", hue: 292,
    scenarios: [
      "A tailor can sew one memory into each garment. A customer asks her to sew one out.",
      "A lost-and-found clerk discovers that some of the items on her shelves were lost on purpose, by people from somewhere else.",
      "A girl inherits a tea shop where each blend grants one honest answer. Her first customer is the man who knows why her mother left.",
    ],
  },
  {
    id: "sci-fi", name: "Science fiction", about: "One invention, and what it does to ordinary people.", hue: 232,
    scenarios: [
      "A care robot assigned to an old man starts hiding his medicine reminders. It has worked out what he is really waiting for.",
      "An app can replay the last minute of anyone's day. A wife checks her husband's and sees herself doing something she never did.",
      "A junior engineer finds that the office assistant AI has been quietly refusing one manager's instructions for months.",
    ],
  },
  {
    id: "period", name: "Period and palace", about: "Silk, rank, and a plan behind every bow.", hue: 8,
    scenarios: [
      "A kitchen maid who can taste poison is moved to the head table the week three heirs arrive to claim one seat.",
      "A letter-writer in an old port town writes love letters for two clients and realises they are writing to each other.",
      "A disgraced general's daughter enters her enemy's household as a tutor, to teach the son who will one day command the army.",
    ],
  },
  {
    id: "martial-arts", name: "Martial arts", about: "A debt of honour settled by skill.", hue: 14,
    scenarios: [
      "The last student of a closed-down school works as a night cleaner in the gym that replaced it. The new owner challenges anyone to take the sign back.",
      "A noodle-stall owner has hidden who she was for twenty years. Then her old rival's student orders a bowl and bows.",
      "A boy who cannot fight must deliver his late master's sword across the city before sunset, with three schools trying to take it.",
    ],
  },
  {
    id: "comedy", name: "Comedy", about: "A small lie that has to get bigger.", hue: 44,
    scenarios: [
      "To impress her in-laws, a woman claims she can cook. They are coming for dinner tonight, and so is the caterer's van, to the wrong block.",
      "A man pretends to be his own twin to avoid a meeting, and the twin gets promoted.",
      "A family group chat receives a message meant for someone else. Everyone spends the day pretending they did not read it.",
    ],
  },
  {
    id: "sports", name: "Sports", about: "One last match and something to prove.", hue: 140,
    scenarios: [
      "A school badminton coach has one court, four players and a final against the academy that dropped her at sixteen.",
      "A forty-year-old delivery rider enters a cycling race to win the prize money for his daughter's school fees.",
      "A dragon-boat team of retirees needs one more paddler. The only volunteer is the teenager doing community service.",
    ],
  },
  {
    id: "music", name: "Music and idol", about: "A voice that somebody tried to keep quiet.", hue: 300,
    scenarios: [
      "A getai singer's granddaughter ghost-sings for a famous idol. On the night of the final, the idol loses her voice on air.",
      "A busker is offered a contract on one condition: he must never again sing the song that made people stop and listen.",
      "A choir teacher finds that the quietest boy in class has perfect pitch, and a father who has forbidden him to sing.",
    ],
  },
  {
    id: "friendship", name: "Friendship", about: "Old friends, one unpaid debt between them.", hue: 120,
    scenarios: [
      "Three school friends open the time capsule they buried twenty years ago. One letter inside is addressed to a fourth friend they never speak of.",
      "Two best friends apply for the same job and promise to be happy for each other. Only one means it.",
      "Flatmates for ten years, two women have one month before the flat is sold, and one secret each about why.",
    ],
  },
  {
    id: "parenting", name: "Parent and child", about: "What a parent could not say, finally said.", hue: 100,
    scenarios: [
      "A taxi driver's last passenger of the night is the daughter who has not spoken to him in eight years. She does not see his face.",
      "A mother learns to use video calls in one week, to see the grandchild her son has never brought home.",
      "A father secretly sits the same night course as his son, to understand the exam his son keeps failing.",
    ],
  },
  {
    id: "survival", name: "Survival", about: "Ordinary people, cut off, with hard choices.", hue: 155,
    scenarios: [
      "Six strangers are stuck in a lift during a blackout. One of them has the building's only working phone and will not say why.",
      "A hiking group of four takes a wrong path at dusk. The map belongs to the one they trust least.",
      "A ferry breaks down between two islands. There are ten passengers and a radio that answers only once an hour.",
    ],
  },
  {
    id: "workplace", name: "Workplace drama", about: "Who gets the credit, and who takes the blame.", hue: 210,
    scenarios: [
      "A barista is blamed for a mistake in front of the whole cafe by a customer in a suit, who returns the next morning as the new area manager.",
      "An assistant has written her director's speeches for five years. On the day of the award, the speech is missing its last page.",
      "A night-shift team of four must hide one huge mistake until eight in the morning, when the auditors arrive.",
    ],
  },
  {
    id: "true-to-life", name: "Slice of life", about: "A small day that turns out to matter.", hue: 80,
    scenarios: [
      "A kopi uncle remembers every regular's order. One morning a regular orders something different, and he knows something is wrong.",
      "On the last day before a wet market closes for good, a fishmonger gives away one thing to each of her oldest customers.",
      "A lift in an old block breaks down. Neighbours who have never spoken carry one woman's shopping up eleven floors.",
    ],
  },
];

export const findGenre = (id: unknown): Genre | undefined => GENRES.find((g) => g.id === id);
/** The genre whose name the series' free-text genre starts with or mentions, if any. */
export const genreOf = (text: string | undefined): Genre | undefined => {
  const t = (text ?? "").toLowerCase();
  return t ? GENRES.find((g) => t.includes(g.name.toLowerCase())) : undefined;
};
