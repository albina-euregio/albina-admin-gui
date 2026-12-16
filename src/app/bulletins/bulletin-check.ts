import { DangerRating } from "../enums/enums";
import { BulletinDaytimeDescriptionModel } from "../models/bulletin-daytime-description.model";
import { BulletinModel } from "../models/bulletin.model";

export type BulletinCheckType =
  | "duplicateRegion"
  | "missingRegion"
  | "missingAvActivityHighlights"
  | "missingAvActivityComment"
  | "missingSnowpackStructureComment"
  | "pendingSuggestions"
  | "missingDangerRating"
  | "missingDangerRatingModificator";

export interface BulletinCheckIssue {
  type: BulletinCheckType;
  /** affected bulletins (empty for region-only issues) */
  bulletins: BulletinModel[];
  /** affected micro regions */
  regions: string[];
}

/**
 * Client-side port of {@code AvalancheBulletinController.checkBulletins} (albina-server).
 *
 * Checks the bulletins of one day for missing and duplicate micro regions, missing text parts,
 * pending suggestions and missing danger ratings within the region of interest. In contrast to the
 * server implementation, each issue reports the affected bulletins and micro regions.
 *
 * @param bulletins all bulletins of the day
 * @param region the region of interest, e.g. {@code AT-07}
 * @param microRegions all micro regions of the region of interest
 */
export function checkBulletins(
  bulletins: BulletinModel[],
  region: { id: string; subRegions?: string[] },
  microRegions: string[],
): BulletinCheckIssue[] {
  const isOwn = (r: string) => r.startsWith(region.id);
  const affects = (r: string) => isOwn(r) || (region.subRegions ?? []).some((s) => r.startsWith(s));
  const issues = new Map<BulletinCheckType, BulletinCheckIssue>();
  const add = (type: BulletinCheckType, bulletin?: BulletinModel, regions: string[] = []) => {
    const issue = issues.get(type) ?? { type, bulletins: [], regions: [] };
    if (bulletin && !issue.bulletins.includes(bulletin)) issue.bulletins.push(bulletin);
    for (const r of regions) if (!issue.regions.includes(r)) issue.regions.push(r);
    issues.set(type, issue);
  };

  const definedRegions = new Map<string, BulletinModel>();
  for (const bulletin of bulletins) {
    for (const r of bulletin.getSavedAndPublishedRegions().filter(isOwn)) {
      const other = definedRegions.get(r);
      if (other && other !== bulletin) {
        add("duplicateRegion", other, [r]);
        add("duplicateRegion", bulletin, [r]);
      }
      definedRegions.set(r, bulletin);
    }
  }

  for (const bulletin of bulletins) {
    const suggested = bulletin.suggestedRegions.filter(isOwn);
    if (suggested.length) add("pendingSuggestions", bulletin, suggested);

    if (!bulletin.getSavedAndPublishedRegions().some(affects) || hasNoSnow(bulletin)) continue;

    if (!bulletin.avActivityHighlightsTextcat) add("missingAvActivityHighlights", bulletin);
    if (!bulletin.avActivityCommentTextcat) add("missingAvActivityComment", bulletin);
    if (!bulletin.snowpackStructureCommentTextcat) add("missingSnowpackStructureComment", bulletin);

    const daytimes = bulletin.hasDaytimeDependency ? [bulletin.forenoon, bulletin.afternoon] : [bulletin.forenoon];
    if (daytimes.some((d) => isMissingDangerRating(d))) add("missingDangerRating", bulletin);

    // like the server, afternoon problems are checked regardless of hasDaytimeDependency
    const problems = [bulletin.forenoon, bulletin.afternoon].flatMap((d) => avalancheProblems(d));
    if (problems.some((p) => p.eawsMatrixInformation?.dangerRatingModificator == null)) {
      add("missingDangerRatingModificator", bulletin);
    }
  }

  const missing = microRegions.filter((r) => isOwn(r) && !definedRegions.has(r));
  if (missing.length) add("missingRegion", undefined, missing);

  const order: BulletinCheckType[] = [
    "duplicateRegion",
    "missingRegion",
    "missingAvActivityHighlights",
    "missingAvActivityComment",
    "missingSnowpackStructureComment",
    "pendingSuggestions",
    "missingDangerRating",
    "missingDangerRatingModificator",
  ];
  return order.filter((type) => issues.has(type)).map((type) => issues.get(type));
}

function dangerRatings(d: BulletinDaytimeDescriptionModel | undefined): DangerRating[] {
  if (!d) return [];
  return d.hasElevationDependency ? [d.dangerRatingAbove, d.dangerRatingBelow] : [d.dangerRatingAbove];
}

function isMissingDangerRating(d: BulletinDaytimeDescriptionModel | undefined): boolean {
  return !d || dangerRatings(d).some((r) => !r || r === DangerRating.missing);
}

function hasNoSnow(bulletin: BulletinModel): boolean {
  const daytimes = bulletin.hasDaytimeDependency ? [bulletin.forenoon, bulletin.afternoon] : [bulletin.forenoon];
  return daytimes.some((d) => dangerRatings(d).includes(DangerRating.no_snow));
}

function avalancheProblems(d: BulletinDaytimeDescriptionModel | undefined) {
  if (!d) return [];
  return [
    d.avalancheProblem1,
    d.avalancheProblem2,
    d.avalancheProblem3,
    d.avalancheProblem4,
    d.avalancheProblem5,
  ].filter((p) => !!p);
}
