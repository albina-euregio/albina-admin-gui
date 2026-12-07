import { formatDate } from "@angular/common";
import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { GenericObservation } from "app/observations/models/generic-observation.model";
import { augmentRegion, initAugmentRegion } from "app/providers/regions-service/augmentRegion";
import { from, Observable } from "rxjs";
import { last, map, mergeMap } from "rxjs/operators";

interface MultimodelPointCsv {
  synop: string;
  lat: string;
  lon: string;
  elev: string;
  name: string;
  code: string;
}

@Injectable()
export class MultimodelSourceService {
  private http = inject(HttpClient);

  private readonly URL = "https://static.avalanche.report/zamg/zamg/";

  private parseCSV<T>(text: string) {
    const lines = text
      .split(/\r?\n/)
      .filter((line) => !!line && !line.startsWith("#"))
      .map((line) => line.split(/;/));
    const [header, ...rest] = lines;
    return rest.map((row) => {
      const entries = row.map((cell, index) => [header[index], cell]);
      return Object.fromEntries(entries) as T;
    });
  }

  getZamgMultiModelPoints(): Observable<GenericObservation[]> {
    // 2025-01-24 08:11Z 2025-01-24-00UTC_snowgrid_C-LAEF_EPS_4800087_HN.png
    // 2025-01-24 20:11Z 2025-01-24-12UTC_snowgrid_C-LAEF_EPS_4800087_HN.png
    // 2025-01-25 08:11Z 2025-01-25-00UTC_snowgrid_C-LAEF_EPS_4800087_HN.png
    // 2025-01-25 20:11Z 2025-01-25-12UTC_snowgrid_C-LAEF_EPS_4800087_HN.png
    const latestRun = (hours: number[]) => {
      // runs are available ~8h15m after their UTC init time
      const available = new Date(Date.now() - (8 * 60 + 15) * 60 * 1000);
      const run = String(hours.filter((h) => h <= available.getUTCHours()).at(-1)).padStart(2, "0");
      return `${formatDate(available, "yyyy-MM-dd", "en-US", "UTC")}-${run}UTC`;
    };
    const ecmwfRun = latestRun([0, 12]);
    const claefRun = latestRun([0, 12]);
    return from(initAugmentRegion()).pipe(
      last(),
      mergeMap(() =>
        this.http.get(`${this.URL}eps_ecmwf/snowgrid_ECMWF_EPS_stationlist.txt`, { responseType: "text" }).pipe(
          map((response) => this.parseCSV<MultimodelPointCsv>(response.toString().replace(/^#\s*/, ""))),
          map((points) =>
            points
              .map((row: MultimodelPointCsv): GenericObservation => {
                const id = row.synop;
                return augmentRegion({
                  $source: "multimodel",
                  $data: row,
                  $id: id,
                  region: row.code,
                  $extraDialogRows: [
                    ...["HN", "HS"].map((type) => ({
                      label: `ECMWF ${type}`,
                      url: `${this.URL}eps_ecmwf/${ecmwfRun}_snowgrid_ECMWF_EPS_${id}_${type}.png`,
                    })),
                    ...["HN", "HS"].map((type) => ({
                      label: `CLAEF ${type}`,
                      url: `${this.URL}eps_claef/${claefRun}_snowgrid_C-LAEF_EPS_${id}_${type}.png`,
                    })),
                  ],
                  latitude: parseFloat(row.lat),
                  longitude: parseFloat(row.lon),
                } as GenericObservation);
              })
              .sort((p1, p2) => p1.region.localeCompare(p2.region)),
          ),
        ),
      ),
    );
  }
}
