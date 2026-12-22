export interface LocationObservation {
  latitude: number;
  longitude: number;
  accuracyKm: number;
  observedAt: number;
  network: "direct" | "proxy" | "mobile" | "unknown";
}
export interface TravelPolicy {
  maximumSpeedKmh: number;
  minimumDistanceKm: number;
  maximumAgeMs: number;
}
export type TravelRisk = { state: "clear" | "detected" | "unknown"; reason: string };

function valid(location: LocationObservation): boolean {
  return Number.isFinite(location.latitude) && Math.abs(location.latitude) <= 90 &&
    Number.isFinite(location.longitude) && Math.abs(location.longitude) <= 180 &&
    Number.isFinite(location.accuracyKm) && location.accuracyKm >= 0 &&
    location.accuracyKm <= 20000 && Number.isFinite(location.observedAt);
}
function distanceKm(a: LocationObservation,b: LocationObservation): number {
  const rad = Math.PI / 180;
  const latitude = (b.latitude - a.latitude) * rad;
  const longitude = (b.longitude - a.longitude) * rad;
  const h = Math.sin(latitude / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(longitude / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.max(0, Math.min(1,h))));
}
export function assessTravel(previous: LocationObservation | null,
  current: LocationObservation, policy: TravelPolicy, now = Date.now()): TravelRisk {
  if (!previous || !valid(previous) || !valid(current) ||
      !Number.isFinite(policy.maximumSpeedKmh) || policy.maximumSpeedKmh <= 0 ||
      !Number.isFinite(policy.minimumDistanceKm) || policy.minimumDistanceKm < 0 ||
      !Number.isFinite(policy.maximumAgeMs) || policy.maximumAgeMs <= 0 ||
      current.observedAt > now || now - current.observedAt > policy.maximumAgeMs ||
      now - previous.observedAt > policy.maximumAgeMs ||
      current.observedAt <= previous.observedAt) {
    return { state: "unknown", reason: "insufficient_location_history" };
  }
  if (previous.network !== "direct" || current.network !== "direct") {
    return { state: "unknown", reason: "network_location_uncertain" };
  }
  const lowerBoundKm = Math.max(0, distanceKm(previous,current) -
    previous.accuracyKm - current.accuracyKm);
  const elapsedHours = (current.observedAt - previous.observedAt) / 3600000;
  if (lowerBoundKm >= policy.minimumDistanceKm &&
      lowerBoundKm / elapsedHours > policy.maximumSpeedKmh) {
    return { state: "detected", reason: "implausible_travel_speed" };
  }
  return { state: "clear", reason: "no_travel_anomaly" };
}
// Compare only authorized observations of the same tenant, app and subject
// with known location uncertainty. IP-API does not supply an accuracy radius;
// use unknown unless a separately justified conservative radius is available.
// Store minimal derived security events and use risk-based step-up.
