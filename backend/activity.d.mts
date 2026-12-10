// Types for backend/activity.mjs (the activity catalogue and the route's limits).
export const ACTIVITY_EVENTS: readonly { name: string; group: string; text: string }[];
export const ACTIVITY_MAX_PER_REQUEST: number;
export const ACTIVITY_PER_VISITOR_PER_DAY: number;
export const ACTIVITY_DAILY_ROWS_DEFAULT: number;
export const SEARCH_TEXT_MAX: number;
export function cleanSearchText(value: unknown): string | null;
export function cleanActivity(raw: unknown): Record<string, unknown> | null;
export function cleanSession(raw: unknown): Record<string, unknown> | null;
