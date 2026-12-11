import { useEffect, useId, useRef } from "react";
import { onAction } from "./actions";

/**
 * @summary The time of day and weather picker beside "Colour by" (brief 18 §4.1).
 * Syntax: two native `<select>` elements in the same pill style as "Colour by". The values live
 *   in CityMap (it owns the map's hour and weather); this component only shows them and asks for
 *   a change through `onTime` / `onWeather`. `null` weather means "Live".
 * Logic: "Auto" follows Boston's clock and "Live" follows Boston's real weather; they are the
 *   defaults. Any other choice is a PREVIEW of how the map looks then, and the map says so in a
 *   note with a one-press way back, so it never looks like a claim that it is snowing now.
 *   The game controller's D-pad steps through both lists (actions "time" and "weather").
 *   `?time=day|dusk|night|auto` and `?wx=clear|cloudy|rain|snow|fog` set the same two values for one visit.
 * Connection: mounted by MapNext.tsx in the tools column (switch `features.timeWeather`);
 *   CityMap.tsx holds `timeMode` and `weatherPreview` and derives the map's phase and weather.
 */
export type TimeChoice = "auto" | "day" | "dusk" | "night";
export type WeatherChoice = "clear" | "cloudy" | "rain" | "snow" | "fog";
const TIMES: TimeChoice[] = ["auto", "day", "dusk", "night"];
const WEATHERS: (WeatherChoice | null)[] = [null, "clear", "cloudy", "rain", "snow", "fog"];
const title = (s: string) => s[0].toUpperCase() + s.slice(1);

type Props = {
  time: TimeChoice;
  /** The hour the map is showing now (what "Auto" resolved to). */
  phase: string;
  weather: WeatherChoice | null;
  /** Boston's real weather preset right now. */
  liveWeather: string;
  onTime: (time: TimeChoice) => void;
  onWeather: (weather: WeatherChoice | null) => void;
};

export function TimeWeather({ time, phase, weather, liveWeather, onTime, onWeather }: Props) {
  const timeId = useId(),
    weatherId = useId();
  const last = useRef({ time, weather, onTime, onWeather });
  useEffect(() => {
    last.current = { time, weather, onTime, onWeather };
  });
  /* Syntax: handlers for the controller's D-pad. Logic: step to the next or previous entry, wrapping round. */
  useEffect(() => {
    const step = <T,>(list: T[], now: T, by: number) => list[(list.indexOf(now) + by + list.length) % list.length];
    const offTime = onAction("time", (by) => {
      last.current.onTime(step(TIMES, last.current.time, Number(by) || 1));
      return true;
    });
    const offWeather = onAction("weather", (by) => {
      last.current.onWeather(step(WEATHERS, last.current.weather, Number(by) || 1));
      return true;
    });
    return () => {
      offTime();
      offWeather();
    };
  }, []);
  const preview = time !== "auto" || weather !== null;
  return (
    <div className="nx-tw" data-preview={preview}>
      <div className="nx-tw-row">
        <div className="nx-pick">
          <label htmlFor={timeId}>Time</label>
          <select id={timeId} value={time} onChange={(e) => onTime(e.target.value as TimeChoice)} data-on={time !== "auto"}>
            <option value="auto">Auto ({phase} now)</option>
            <option value="day">Day</option>
            <option value="dusk">Dusk</option>
            <option value="night">Night</option>
          </select>
        </div>
        <div className="nx-pick">
          <label htmlFor={weatherId}>Weather</label>
          <select id={weatherId} value={weather ?? ""} onChange={(e) => onWeather((e.target.value || null) as WeatherChoice | null)} data-on={weather !== null}>
            <option value="">Live ({liveWeather} now)</option>
            {WEATHERS.slice(1).map((w) => (
              <option key={w} value={w!}>
                {title(w!)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {/* Syntax: rendered only while a preview is on. Logic: says plainly that this is not Boston
          right now and what the real conditions are; one button returns to Auto and Live. */}
      {preview && (
        <p className="nx-tw-note" role="status">
          Preview{weather ? ": " + weather : ""}
          {time !== "auto" ? (weather ? ", " : ": ") + time : ""}. Boston right now: {liveWeather}.
          <button
            type="button"
            className="nx-pick-off"
            onClick={() => {
              onTime("auto");
              onWeather(null);
            }}
          >
            Back to live
          </button>
        </p>
      )}
    </div>
  );
}
