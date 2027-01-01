// Pick a genre, then (if you like) one of its ready storylines. Both only fill in text you can change.
import type { CSSProperties } from "react";
import { GENRES, findGenre } from "../shared/genres";

export function GenrePick({ value, onGenre, onScenario, idea }: { value: string; onGenre: (id: string) => void; onScenario?: (text: string) => void; idea?: string }) {
  const g = findGenre(value);
  return (
    <div className="genre-pick">
      <div className="genre-row" role="listbox" aria-label="Genre">
        {GENRES.map((x, i) => (
          <button type="button" key={x.id} role="option" aria-selected={x.id === value} className={`genre-tile${x.id === value ? " on" : ""}`} style={{ "--hue": x.hue, "--i": Math.min(i, 12) } as CSSProperties} onClick={() => onGenre(x.id === value ? "" : x.id)} title={x.about}>
            <b>{x.name}</b>
            <small>{x.about}</small>
          </button>
        ))}
      </div>
      {g && onScenario && (
        <div className="scenarios" key={g.id}>
          <span className="label">Start from a storyline, or write your own below</span>
          {g.scenarios.map((s, i) => (
            <button type="button" key={s} className={`scenario${idea === s ? " on" : ""}`} style={{ "--i": i } as CSSProperties} onClick={() => onScenario(s)}>{s}</button>
          ))}
        </div>
      )}
    </div>
  );
}
