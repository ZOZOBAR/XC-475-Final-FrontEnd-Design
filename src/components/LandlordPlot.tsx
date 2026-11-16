import { safeHttpUrl } from "../data/safe";
import { useState } from "react";
import { Segmented } from "./Segmented";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { monthLabel, number } from "../data/landlordLab";

// Syntax: one typed component composes line or bar charts from the same row shape; SVG fill/stroke
//   accept CSS var() so the data, slate and attention tokens drive every chart colour.
// Logic: graph clicks and accessible table buttons select the same filter.
// Connection: page-scoped charts retain provenance without changing area charts.
export function LandlordPlot({
  title,
  rows,
  kind = "bar",
  selected,
  onSelect,
  source,
  note,
  unit = "records",
}: {
  title: string;
  rows: { label: string; value: number }[];
  kind?: "line" | "bar";
  selected?: string;
  onSelect?: (label: string) => void;
  source: string;
  note: string;
  unit?: string;
}) {
  const [view, setView] = useState("Chart");
  return (
    <section className="lab-plot">
      <div className="lab-chart-head">
        <h2>{title}</h2>
        <span className="mono">{unit.toUpperCase()}</span>
      </div>
      <Segmented
        label={title + " view"}
        options={["Chart", "Numbers"]}
        value={view}
        onChange={setView}
      />
      {view === "Chart" && (
        <div
          className="lab-canvas"
          role="group"
          aria-label={`${title}. ${rows.map((row) => `${row.label}: ${row.value}`).join("; ")}`}
        >
          <ResponsiveContainer width="100%" height={260} minWidth={0}>
            {kind === "line" ? (
              <LineChart
                data={rows}
                margin={{ left: 0, right: 24, top: 15, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tickFormatter={(label) =>
                    String(label).length === 4
                      ? String(label)
                      : monthLabel(String(label))
                  }
                  fontSize={12}
                />
                <YAxis width={48} fontSize={12} />
                <Tooltip
                  labelFormatter={(label) => String(label)}
                  formatter={(value) => [number(Number(value)), unit]}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="var(--color-data)"
                  strokeWidth={3}
                  dot={({
                    cx,
                    cy,
                    payload,
                  }: {
                    cx?: number;
                    cy?: number;
                    payload?: { label: string };
                  }) => (
                    <circle
                      className="recharts-line-dot"
                      cx={cx}
                      cy={cy}
                      r={selected === payload?.label ? 7 : 5}
                      fill="var(--color-data)"
                      stroke="var(--color-surface)"
                      strokeWidth={2}
                      role={onSelect ? "button" : undefined}
                      tabIndex={onSelect ? 0 : undefined}
                      aria-label={
                        onSelect ? `Focus ${payload?.label}` : undefined
                      }
                      style={{ cursor: onSelect ? "pointer" : "default" }}
                      onClick={(event) => {
                        event.stopPropagation();
                        if (payload) onSelect?.(payload.label);
                      }}
                      onKeyDown={(event) => {
                        if (["Enter", " "].includes(event.key) && payload) {
                          event.preventDefault();
                          onSelect?.(payload.label);
                        }
                      }}
                    />
                  )}
                  activeDot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            ) : (
              <BarChart
                data={rows}
                layout="vertical"
                margin={{ left: 0, right: 24, top: 12, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" fontSize={12} />
                <YAxis
                  dataKey="label"
                  type="category"
                  width={135}
                  fontSize={12}
                  tickLine={false}
                />
                <Tooltip formatter={(value) => [number(Number(value)), unit]} />
                <Bar
                  dataKey="value"
                  barSize={22}
                  isAnimationActive={false}
                  onClick={(entry) => onSelect?.(String(entry.payload.label))}
                >
                  {rows.map((row) => (
                    <Cell
                      key={row.label}
                      fill={selected === row.label ? "var(--color-attention)" : "var(--color-data)"}
                      cursor={onSelect ? "pointer" : "default"}
                    />
                  ))}
                </Bar>
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
      <p className="lab-chart-hint">
        {onSelect
          ? `Click ${kind === "line" ? "a month" : "a bar"} to focus the view.`
          : "Hover for values."}
      </p>
      {view === "Numbers" && (
        <div className="table-scroll">
          <table>
            <caption className="sr-only">{title}</caption>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row">
                    {onSelect ? (
                      <button
                        onClick={() => onSelect(row.label)}
                        aria-pressed={selected === row.label}
                      >
                        {kind === "line" ? row.label : row.label}
                      </button>
                    ) : (
                      row.label
                    )}
                  </th>
                  <td>{number(row.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="chart-note">{note}</p>
      <a className="source-link" href={safeHttpUrl(source)} target="_blank" rel="noopener noreferrer">
        Original source ↗
      </a>
    </section>
  );
}
