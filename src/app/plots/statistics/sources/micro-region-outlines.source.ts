import type { RegionsService } from "app/providers/regions-service/regions.service";

import type { MicroRegionOutlines } from "../core/plot-definition";

/** Current outlines (`@eaws/micro-regions`) of the micro-regions of the internal regions, as shown on the map. */
export async function loadMicroRegionOutlines(regionsService: RegionsService): Promise<MicroRegionOutlines> {
  const regions = await regionsService.getInternalServerRegionsAsync();
  return {
    type: "FeatureCollection",
    features: regions.features.map((feature) => ({
      type: "Feature",
      geometry: feature.geometry,
      properties: { id: feature.properties.id },
    })),
  };
}
