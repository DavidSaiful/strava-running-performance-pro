// Browser bundle of the same engines used by the server app (for the live Claude-hosted dashboard).
export { computeAnalytics } from "./analytics";
export { buildPlan, readiness } from "./coach";
export { zoneBounds, zoneSeconds, fmtPace, fmtDuration, paceSecPerKm, ZONE_NAMES } from "./physio";
