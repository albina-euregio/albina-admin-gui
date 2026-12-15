export enum DangerRating {
  missing = "missing",
  no_snow = "no_snow",
  no_rating = "no_rating",
  low = "low",
  moderate = "moderate",
  considerable = "considerable",
  high = "high",
  very_high = "very_high",
}

export const WarnLevel = {
  [DangerRating.missing]: -2,
  [DangerRating.no_snow]: -1,
  [DangerRating.no_rating]: 0,
  [DangerRating.low]: 1,
  [DangerRating.moderate]: 2,
  [DangerRating.considerable]: 3,
  [DangerRating.high]: 4,
  [DangerRating.very_high]: 5,
};

/** Official EAWS danger rating colours. */
export const DANGER_RATING_COLORS = {
  [DangerRating.low]: "#CCFF66",
  [DangerRating.moderate]: "#FFFF00",
  [DangerRating.considerable]: "#FF9900",
  [DangerRating.high]: "#FF0000",
  [DangerRating.very_high]: "#000000",
  [DangerRating.missing]: "#969696",
  [DangerRating.no_snow]: "#A0522D", // TODO use correct color
} as const;

/**
 * Core Zones
 * The published danger level always applies to the core zone (marked in blue) — the area where avalanche danger is highest. The core zone includes the elevation range (in meters above sea level) and the aspect (the slope's orientation, e.g., north aspect: a slope facing north).
 * Elevation ranges and/or aspects outside the core zone are marked in white. In these areas, the avalanche warning service estimates the avalanche danger to be approximately one danger level lower than in the core zone.
 */
export const OutsideCoreZone = {
  [DangerRating.missing]: DangerRating.missing,
  [DangerRating.no_snow]: DangerRating.no_snow,
  [DangerRating.no_rating]: DangerRating.no_rating,
  [DangerRating.low]: DangerRating.low,
  [DangerRating.moderate]: DangerRating.low,
  [DangerRating.considerable]: DangerRating.moderate,
  [DangerRating.high]: DangerRating.considerable,
  [DangerRating.very_high]: DangerRating.high,
};

export enum DangerRatingModificator {
  none = "none",
  minus = "minus",
  equal = "equal",
  plus = "plus",
}

export enum BulletinStatus {
  missing,
  draft,
  submitted,
  published,
  updated,
  resubmitted,
  republished,
}

export enum RegionStatus {
  suggested,
  saved,
  published,
}

export enum Aspect {
  N = "N",
  NE = "NE",
  E = "E",
  SE = "SE",
  S = "S",
  SW = "SW",
  W = "W",
  NW = "NW",
}

export enum AvalancheProblem {
  new_snow = "new_snow",
  wind_slab = "wind_slab",
  persistent_weak_layers = "persistent_weak_layers",
  wet_snow = "wet_snow",
  gliding_snow = "gliding_snow",
  cornices = "cornices",
  no_distinct_avalanche_problem = "no_distinct_avalanche_problem",
}

export enum AvalancheType {
  slab = "slab",
  loose = "loose",
  glide = "glide",
}
export enum IncidentAvalancheType {
  slab = "slab",
  loose = "loose",
  glide = "glide",
  cornice = "cornice",
  unknown = "unknown",
}

export enum DangerPattern {
  dp1 = "dp1",
  dp2 = "dp2",
  dp3 = "dp3",
  dp4 = "dp4",
  dp5 = "dp5",
  dp6 = "dp6",
  dp7 = "dp7",
  dp8 = "dp8",
  dp9 = "dp9",
  dp10 = "dp10",
}

export enum StrategicMindset {
  assessment = "assessment",
  stepping_out = "stepping_out",
  status_quo = "status_quo",
  stepping_back = "stepping_back",
  entrenchment = "entrenchment",
  free_ride = "free_ride",
  high_alert = "high_alert",
  spring_diurnal = "spring_diurnal",
}

export enum AvalancheSize {
  small = "small",
  medium = "medium",
  large = "large",
  very_large = "very_large",
  extreme = "extreme",
}
export enum IncidentAvalancheSize {
  small = "small",
  small_medium = "small_medium",
  medium = "medium",
  medium_large = "medium_large",
  large = "large",
  large_very_large = "large_very_large",
  very_large = "very_large",
  very_large_extreme = "very_large_extreme",
  extreme = "extreme",
  unknown = "unknown",
}

export enum SnowpackStability {
  good = "good",
  fair = "fair",
  poor = "poor",
  very_poor = "very_poor",
}

export enum Frequency {
  none = "none",
  few = "few",
  some = "some",
  many = "many",
}

export enum Tendency {
  decreasing = "decreasing",
  steady = "steady",
  increasing = "increasing",
}

export enum DangerRatingDirection {
  up = "up",
  down = "down",
}

export enum UserRole {
  SUPERADMIN = "SUPERADMIN",
  ADMIN = "ADMIN",
  FORECASTER = "FORECASTER",
  FOREMAN = "FOREMAN",
  OBSERVER = "OBSERVER",
}

export enum TextcatTextfield {
  avActivityComment = "avActivityComment",
  avActivityHighlights = "avActivityHighlights",
  generalHeadlineComment = "generalHeadlineComment",
  highlights = "highlights",
  snowpackStructureComment = "snowpackStructureComment",
  snowpackStructureHighlights = "snowpackStructureHighlights",
  synopsisComment = "synopsisComment",
  synopsisHighlights = "synopsisHighlights",
  tendencyComment = "tendencyComment",
  travelAdvisoryComment = "travelAdvisoryComment",
  travelAdvisoryHighlights = "travelAdvisoryHighlights",
}

export enum PublicationChannel {
  Website = "website",
  Email = "email",
  Telegram = "telegram",
  WhatsApp = "whatsapp",
  Push = "push",
  All = "",
}
