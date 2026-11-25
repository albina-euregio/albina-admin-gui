import {
  type GenericObservation,
  Aspect,
  ObservationSource,
  type ObservationTableRow,
  ObservationType,
} from "../../generic-observation";

/**
 * Observation of the Atesmaps partner API (https://api.atesmaps.org/docs), as reported in the Floc app
 */
export type FlocObservationCollection = GeoJSON.FeatureCollection<GeoJSON.Point, FlocObservationProperties> & {
  numberMatched: number;
  numberReturned: number;
  nextPageToken: string | null;
};

export type FlocObservation = GeoJSON.Feature<GeoJSON.Point, FlocObservationProperties> & { id: string };

export interface FlocObservationProperties {
  type: "observation";
  title?: string;
  date?: string;
  directoryId?: string;
  images?: string[];
  imageUrls?: string[];
  link?: string;
  observationTypes?: Partial<Record<FlocObservationType, { status?: boolean; values?: FlocValues }>>;
  user?: { username?: string; Ta?: number; Ra?: number };
}

type FlocObservationType = "quick" | "avalanche" | "accident" | "snowpack" | "weather";

type FlocValues = Record<string, unknown> & {
  comments?: string | null;
  orientation?: Record<string, boolean | null>;
  altitude?: string | null;
};

/**
 * Aspects are given in Spanish (O = oeste = west)
 */
const aspects: Record<string, Aspect> = {
  N: Aspect.N,
  NE: Aspect.NE,
  E: Aspect.E,
  SE: Aspect.SE,
  S: Aspect.S,
  SO: Aspect.SW,
  O: Aspect.W,
  NO: Aspect.NW,
};

export function convertFloc(feature: FlocObservation): GenericObservation {
  const { properties } = feature;
  const forms = Object.fromEntries(
    Object.entries(properties.observationTypes ?? {})
      .filter(([, form]) => form?.status)
      .map(([type, form]) => [type, form.values ?? {}]),
  ) as Partial<Record<FlocObservationType, FlocValues>>;
  const values = Object.values(forms);
  const aspect = values
    .flatMap((v) => Object.entries(v.orientation ?? {}))
    .filter(([, selected]) => selected)
    .map(([key]) => aspects[key])
    .find((a) => a);
  const elevation = values.map((v) => Number(v.altitude)).find((e) => Number.isFinite(e) && e > 0);
  const user = properties.user?.username?.trim();
  return {
    $id: feature.id,
    $data: properties,
    $externalURL: properties.link,
    $externalImgs: properties.imageUrls?.length ? properties.imageUrls : undefined,
    $extraDialogRows: [
      { label: "Floc", value: Object.keys(forms).join(", ") },
      ...(Number(properties.user?.Ta) >= 0 ? [{ label: "Terrain experience", number: properties.user.Ta }] : []),
      ...(Number(properties.user?.Ra) >= 0 ? [{ label: "Avalanche experience", number: properties.user.Ra }] : []),
    ] satisfies ObservationTableRow[],
    $source: ObservationSource.Floc,
    $type: forms.avalanche
      ? ObservationType.Avalanche
      : forms.snowpack
        ? ObservationType.Profile
        : ObservationType.SimpleObservation,
    aspect,
    authorName: user && user !== "annonymous" ? user : undefined,
    content: values
      .map((v) => v.comments?.trim())
      .filter((s) => !!s)
      .join(" – "),
    elevation,
    eventDate: properties.date ? new Date(properties.date) : undefined,
    latitude: feature.geometry?.coordinates?.[1],
    locationName: properties.title?.trim(),
    longitude: feature.geometry?.coordinates?.[0],
    region: undefined,
  };
}
