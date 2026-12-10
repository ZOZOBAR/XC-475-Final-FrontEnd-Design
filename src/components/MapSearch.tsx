import { useId, useMemo, useState } from "react";
import { bedsLabel, money, type Home } from "../data/demo";
import { matchedAddress } from "../data/evidenceText";

/**
 * @summary "Search an address or building": finds one of the homes already on the map (brief 14 §A6).
 * Syntax: the ARIA combobox pattern: an `<input role="combobox">` that owns a `<ul role="listbox">`
 *   through `aria-controls`, with `aria-activedescendant` naming the highlighted option. `useMemo`
 *   recomputes the matches only when the text or the homes change.
 * Logic: looks in each loaded home's verified street address and its title, ignoring case, and
 *   shows up to six. ↑/↓ move the highlight, Enter picks it, Esc closes the list. Nothing is
 *   geocoded: when no loaded home matches, it says so and the map stays where it is. A home with
 *   no verified address is listed by its title, never by a guessed street.
 * Connection: rendered in CityMap's toolbar on Explore; `onPick` selects the home and eases the
 *   camera to it. Address comes from matchedAddress() (src/data/evidenceText.ts). Styles:
 *   .map-search in src/components/CityMap.css.
 */
export function MapSearch({ homes, onPick }: { homes: Home[]; onPick: (id: string) => void }) {
  const inputId = useId(),
    listId = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const query = text.trim().toLowerCase();
  const matches = useMemo(
    () =>
      query
        ? homes
            .map((home) => ({ home, label: matchedAddress(home.evidence) ?? home.title }))
            .filter(({ home, label }) => (label + " " + home.title).toLowerCase().includes(query))
            .slice(0, 6)
        : [],
    [homes, query],
  );
  const pick = (index: number) => {
    const match = matches[index];
    if (!match) return;
    setText(match.label);
    setOpen(false);
    onPick(match.home.id);
  };
  const showList = open && !!query;
  return (
    <div className="map-search">
      <label htmlFor={inputId}>Search an address or building</label>
      <input
        id={inputId}
        type="search"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        placeholder="For example, Park Dr"
        aria-expanded={showList && matches.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && matches[active] ? listId + "-" + active : undefined}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            // Esc closes the list first; it must not also close the home card behind it.
            if (showList) e.stopPropagation();
            setOpen(false);
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (!matches.length) return;
            e.preventDefault();
            setOpen(true);
            setActive((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
          } else if (e.key === "Enter" && showList) {
            e.preventDefault();
            pick(active);
          }
        }}
      />
      {/* Syntax: onPointerDown preventDefault keeps focus in the input, so the blur handler does
          not close the list before the click lands. Logic: one row per match: street (or title),
          rent, size. Connection: `pick` above. */}
      <ul id={listId} role="listbox" aria-label="Matching homes" hidden={!showList || !matches.length} onPointerDown={(e) => e.preventDefault()}>
        {matches.map(({ home, label }, index) => (
          <li
            key={home.id}
            id={listId + "-" + index}
            role="option"
            aria-selected={index === active}
            onMouseEnter={() => setActive(index)}
            onClick={() => pick(index)}
          >
            <strong>{label}</strong>
            <span>
              {money(home.rent)} · {bedsLabel(home.beds)}
            </span>
          </li>
        ))}
      </ul>
      {/* Syntax: role="status" is read out politely. Logic: say plainly that nothing matched;
          never invent a location. Connection: brief 14 §A6 wording. */}
      <p className="map-search-empty" role="status">
        {showList && !matches.length ? "No listed homes match ‘" + text.trim() + "’." : ""}
      </p>
    </div>
  );
}
