import { Feature, FeatureCollectionSchema } from "@albina-euregio/linea/listing";
import { Injectable } from "@angular/core";
import * as v from "valibot";

@Injectable()
export class GraphicsService {
  /** Weather stations of the LINEA listing, without duplicates. */
  async loadLineaStations(): Promise<Feature[]> {
    const stationById = new Map<string, Feature>();
    const response = await fetch("/eaws_weather_stations/linea.geojson");
    const json = await response.json();
    const collection = v.parse(FeatureCollectionSchema, json);

    for (const feature of collection.features) {
      if (!stationById.has(feature.id)) {
        stationById.set(feature.id, feature);
      }
    }

    return [...stationById.values()];
  }
}
