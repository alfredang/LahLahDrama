const PATHS = {
  flow: "M3 6h5v5H3zM16 4h5v5h-5zM16 15h5v5h-5zM8 8.5h3c2 0 2-2 5-2M8 8.5h3c2 0 2 9 5 9",
  platforms: "M4 6h16v9H4zM9 19h6M12 15v4M10 8.5l4 2-4 2z",
  episodes: "M4 5h16v14H4zM4 9h16M8 5v4M16 5v4M10 12l5 2.5-5 2.5z",
  storyboard: "M3 4h8v7H3zM13 4h8v7h-8zM3 13h8v7H3zM13 13h8v7h-8z",
  characters: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1-4 4.5-5 8-5s7 1 8 5",
  locations: "M12 21c4-5 7-8 7-12a7 7 0 1 0-14 0c0 4 3 7 7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  check: "M5 4h14v16H5zM8.5 12l2.5 2.5 4.5-5",
  film: "M4 5h16v14H4zM8 5v14M16 5v14M4 9.5h4M4 14.5h4M16 9.5h4M16 14.5h4",
  post: "M6 8a2.5 2.5 0 1 0 0-.1M6 16a2.5 2.5 0 1 0 0 .1M8 9.5l12 8M8 14.5l12-8",
  scripts: "M6 3h9l4 4v14H6zM15 3v4h4M9 11h7M9 14h7M9 17h4",
  shots: "M3 7h13v11H3zM16 11l5-3v9l-5-3z",
  prompts: "M4 6l6 6-6 6M13 18h7",
  spark: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z",
  collapse: "M15 6l-6 6 6 6",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1",
  theme: "M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1",
  screen: "M3 5h18v11H3zM9 20h6M12 16v4",
  export: "M12 15V4M8 8l4-4 4 4M4 15v5h16v-5",
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name, size = 16 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
