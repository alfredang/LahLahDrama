const PATHS = {
  episodes: "M4 5h16v14H4zM4 9h16M8 5v4M16 5v4M10 12l5 2.5-5 2.5z",
  storyboard: "M3 4h8v7H3zM13 4h8v7h-8zM3 13h8v7H3zM13 13h8v7h-8z",
  characters: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1-4 4.5-5 8-5s7 1 8 5",
  scripts: "M6 3h9l4 4v14H6zM15 3v4h4M9 11h7M9 14h7M9 17h4",
  shots: "M3 7h13v11H3zM16 11l5-3v9l-5-3z",
  prompts: "M4 6l6 6-6 6M13 18h7",
  spark: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z",
  collapse: "M15 6l-6 6 6 6",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1",
  theme: "M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z",
  export: "M12 15V4M8 8l4-4 4 4M4 15v5h16v-5",
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name, size = 16 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
