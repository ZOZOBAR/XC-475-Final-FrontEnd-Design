import type { DataStatus } from "../data/api";
/**
 * @summary Maps the API's DataStatus enum to Siyu's four empty-state phrases.
 * Syntax: `Record<DataStatus, string | null>` forces every enum value to be handled; a null
 *   phrase means "render nothing" (records were found, so the data itself is the message).
 * Logic: the phrases are deliberately distinct (Design System V1 §05): "No records found" is a
 *   completed query with nothing in it, "Data unavailable" is missing coverage or connection,
 *   "Not verified" is a value without an established join, "Coming later" is a planned feature.
 *   The label is text, not colour, so it reads the same for everyone.
 * Connection: NeighborhoodBackend and RecordExplorer render it next to each block; the restyle
 *   brief (03) styles `.status-label` further without changing the words.
 */
const statusPhrase: Record<DataStatus, string | null> = {
  records_found: null,
  no_records_found: "No records found",
  data_unavailable: "Data unavailable",
  not_verified: "Not verified",
  coming_later: "Coming later",
};
export function StatusLabel({
  status,
  note,
}: {
  status: DataStatus | undefined;
  note?: string | null;
}) {
  const phrase = status ? statusPhrase[status] : null;
  if (!phrase) return null;
  return (
    <span className="status-label" data-status={status}>
      {phrase}
      {note ? <small> · {note}</small> : null}
    </span>
  );
}
