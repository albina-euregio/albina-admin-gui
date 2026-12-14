import { test, expect } from "@playwright/test";

import {
  AvyrefCollection,
  avyrefAvalanches,
  avyrefEmbedUrl,
  AvyrefFeature,
  avyrefPersons,
  avyrefToGeodata,
  getAvyref,
  isAvyrefPhoto,
  withAvyref,
} from "../src/app/incidents/avyref";
import { IncidentAttachment } from "../src/app/incidents/incident-report.model";

const geojson: AvyrefCollection = {
  type: "FeatureCollection",
  features: [],
  avyref: { schemaVersion: 2, avalanches: [{ avalancheId: "a1", type: "PRIMARY" }] },
};

const photo = {
  id: "8c4e4f8e-3c1b-4c55-9d43-0b8d5c1c2f10",
  fileName: "avalanche.jpg",
  mediaType: "image/jpeg",
} as IncidentAttachment;

test("offers avyref for uploaded and staged images", () => {
  expect(isAvyrefPhoto(photo)).toBe(true);
  expect(isAvyrefPhoto({ ...photo, mediaType: "application/pdf" })).toBe(false);
  const file = new Blob([], { type: "image/jpeg" }) as File;
  expect(isAvyrefPhoto({ ...photo, id: undefined, file })).toBe(true);
  expect(isAvyrefPhoto({ ...photo, id: undefined, file, mediaType: "application/pdf" })).toBe(false);
  expect(isAvyrefPhoto({ ...photo, id: undefined })).toBe(false);
});

test("stores the result in customData and keeps other custom data", () => {
  const attachment = { ...photo, customData: { other: 1 } };
  const updated = withAvyref(attachment, geojson);
  expect(updated.customData).toEqual({ other: 1, avyref: geojson });
  expect(attachment.customData).toEqual({ other: 1 });
  expect(getAvyref(updated)).toBe(geojson);
});

test("ignores custom data that isn't an avyref result", () => {
  expect(getAvyref(photo)).toBeUndefined();
  expect(getAvyref({ ...photo, customData: { avyref: { type: "FeatureCollection" } } })).toBeUndefined();
  expect(getAvyref({ ...photo, customData: { avyref: "x" } })).toBeUndefined();
});

test("builds the embed URL", () => {
  expect(avyrefEmbedUrl("https://avalanche.report/admin/incidents/1").href).toBe(
    "https://avalanche.report/avyref/?embed=",
  );
  expect(avyrefEmbedUrl("http://localhost:4200/incidents").href).toBe("http://localhost:4200/avyref/?embed=");
});

const crown = (avalancheId: string, coordinates: number[][]): AvyrefFeature => ({
  type: "Feature",
  geometry: { type: "LineString", coordinates },
  properties: { layer: "avalanche", type: "crown", avalancheId },
});

const area = (avalancheId: string, ring: number[][]): AvyrefFeature => ({
  type: "Feature",
  geometry: { type: "Polygon", coordinates: [ring] },
  properties: { layer: "avalanche", type: "avalanche", avalancheId },
});

const collection = (features: AvyrefFeature[], avalancheIds = ["a1"]): AvyrefCollection => ({
  type: "FeatureCollection",
  features,
  avyref: { schemaVersion: 2, avalanches: avalancheIds.map((avalancheId) => ({ avalancheId, type: "PRIMARY" })) },
});

test("writes the crown as the line and puts the point in its middle", () => {
  const fc = collection([
    crown("a1", [
      [11.0, 47.0, 2000],
      [11.002, 47.002, 2010],
    ]),
  ]);
  expect(avyrefToGeodata(fc, "a1")).toEqual({
    line: "47.000000, 11.000000\n47.002000, 11.002000",
    midpoint: { lat: 47.001, lng: 11.001 },
    fields: {},
  });
});

test("puts the point halfway along an unevenly spaced crown, not at the vertex average", () => {
  // Three vertices close together at the start, then one far away: the vertex average lies near
  // the start, the middle by length halfway to the far end.
  const fc = collection([
    crown("a1", [
      [11.0, 47.0],
      [11.0001, 47.0],
      [11.0002, 47.0],
      [11.01, 47.0],
    ]),
  ]);
  const { midpoint } = avyrefToGeodata(fc, "a1");
  expect(midpoint?.lat).toBe(47);
  expect(midpoint?.lng).toBeCloseTo(11.005, 5);
});

test("writes the whole avalanche as the polygon without the closing vertex", () => {
  const ring = [
    [11.0, 47.0],
    [11.01, 47.0],
    [11.01, 47.01],
    [11.0, 47.0],
  ];
  const fc = collection([area("a1", ring)]);
  expect(avyrefToGeodata(fc, "a1")).toEqual({
    polygon: "47.000000, 11.000000\n47.000000, 11.010000\n47.010000, 11.010000",
    fields: {},
  });
});

test("leaves out what avyref has nothing for", () => {
  expect(avyrefToGeodata(collection([]), "a1")).toEqual({ fields: {} });
  const ring = [
    [11.0, 47.0],
    [11.01, 47.0],
    [11.01, 47.01],
    [11.0, 47.0],
  ];
  expect(Object.keys(avyrefToGeodata(collection([area("a1", ring)]), "a1"))).toEqual(["fields", "polygon"]);
  expect(
    Object.keys(
      avyrefToGeodata(
        collection([
          crown("a1", [
            [11, 47],
            [11.1, 47],
          ]),
        ]),
        "a1",
      ),
    ),
  ).toEqual(["fields", "line", "midpoint"]);
});

test("takes only the features of the chosen avalanche from the avalanche layer", () => {
  const otherPart: AvyrefFeature = {
    ...crown("a1", [
      [12, 48],
      [12.1, 48],
    ]),
    properties: { layer: "avalanche", type: "stauchwall", avalancheId: "a1" },
  };
  const incident: AvyrefFeature = {
    ...crown("a1", [
      [13, 46],
      [13.1, 46],
    ]),
    properties: { layer: "incident", type: "crown", avalancheId: "a1" },
  };
  const fc = collection(
    [
      crown("a2", [
        [10, 47],
        [10.1, 47],
      ]),
      otherPart,
      incident,
      crown("a1", [
        [11, 47],
        [11.1, 47],
      ]),
    ],
    ["a1", "a2"],
  );
  expect(avyrefToGeodata(fc, "a1").line).toBe("47.000000, 11.000000\n47.000000, 11.100000");
  expect(avyrefToGeodata(fc, "a2").line).toBe("47.000000, 10.000000\n47.000000, 10.100000");
});

test("lists every avalanche of every georeferenced attachment", () => {
  const first = withAvyref(
    { ...photo, fileName: "one.jpg" },
    {
      ...collection([], ["a1", "a2"]),
      avyref: {
        schemaVersion: 2,
        name: "Gully",
        avalanches: [
          { avalancheId: "a1", type: "PRIMARY" },
          { avalancheId: "a2", type: "SECONDARY" },
        ],
      },
    },
  );
  const second = withAvyref({ ...photo, id: "other", fileName: "two.jpg" }, collection([], ["b1"]));
  const plain = { ...photo, id: "plain" } as IncidentAttachment;
  const avalanches = avyrefAvalanches([first, plain, second]);
  expect(avalanches.map((a) => [a.attachment.fileName, a.avalancheId, a.type, a.name])).toEqual([
    ["one.jpg", "a1", "PRIMARY", "Gully"],
    ["one.jpg", "a2", "SECONDARY", "Gully"],
    ["two.jpg", "b1", "PRIMARY", undefined],
  ]);
  expect(avyrefAvalanches(undefined)).toEqual([]);
});

const ring = [
  [11.0, 47.0],
  [11.01, 47.0],
  [11.01, 47.01],
  [11.0, 47.0],
];
const measuredArea = (type: string, properties: Record<string, unknown>, avalancheId = "a1"): AvyrefFeature => ({
  type: "Feature",
  geometry: { type: "Polygon", coordinates: [ring] },
  properties: { layer: "avalanche", type, avalancheId, ...properties },
});

test("fills aspect, elevation range and widths from the metric properties", () => {
  const fc = collection([
    measuredArea("avalanche", {
      aspect: 10,
      maxAltitude: 2410.6,
      minAltitude: 1980.2,
      contourWidth: 140,
      slopeMean: 28,
      eawsSize: 3.3,
    }),
    measuredArea("release", {
      aspect: 46,
      maxAltitude: 2410.6,
      minAltitude: 2300,
      contourWidth: 85.4,
      slopeMean: 37.6,
      eawsSize: 2.8,
    }),
    measuredArea("deposit", { aspect: 350, maxAltitude: 2050, minAltitude: 1980.2, contourWidth: 60.6 }),
    {
      type: "Feature",
      geometry: { type: "LineString", coordinates: ring },
      properties: { layer: "avalanche", type: "mainPath", avalancheId: "a1", length: 811.7 },
    },
  ]);
  expect(avyrefToGeodata(fc, "a1").fields).toEqual({
    startZoneAspect: "NE",
    startZoneElevation: 2411,
    depositElevation: 1980,
    startZoneIncline: 38,
    slabWidth: 85,
    depositWidth: 61,
    avalancheLength: 812,
    avalancheSize: "large_very_large",
  });
});

test("takes the start zone aspect from the whole avalanche without a release area", () => {
  const fc = collection([
    measuredArea("avalanche", { aspect: 337.6, maxAltitude: 2000, minAltitude: 1800, slopeMean: 31.2 }),
  ]);
  expect(avyrefToGeodata(fc, "a1").fields).toEqual({
    startZoneAspect: "N",
    startZoneElevation: 2000,
    startZoneIncline: 31,
    depositElevation: 1800,
  });
});

test("ignores missing or invalid metric values and other avalanches", () => {
  const fc = collection(
    [
      measuredArea("avalanche", { aspect: "NE", maxAltitude: null, contourWidth: 0, eawsSize: "3" }),
      {
        type: "Feature",
        geometry: { type: "LineString", coordinates: ring },
        properties: { layer: "avalanche", type: "mainPath", avalancheId: "a1", length: 0 },
      },
      measuredArea("release", { contourWidth: Number.NaN }),
      measuredArea("avalanche", { aspect: 180, maxAltitude: 2000 }, "a2"),
      {
        ...measuredArea("deposit", { contourWidth: 50 }),
        properties: { layer: "incident", type: "deposit", avalancheId: "a1", contourWidth: 50 },
      },
    ],
    ["a1", "a2"],
  );
  expect(avyrefToGeodata(fc, "a1").fields).toEqual({});
  expect(avyrefToGeodata(fc, "a2").fields).toEqual({ startZoneAspect: "S", startZoneElevation: 2000 });
});

test("rounds the EAWS size estimate to the nearest half size, within 1 to 5", () => {
  const size = (eawsSize: number) =>
    avyrefToGeodata(collection([measuredArea("avalanche", { eawsSize })]), "a1").fields.avalancheSize;
  expect(size(0.4)).toBe("small");
  expect(size(1.2)).toBe("small");
  expect(size(1.3)).toBe("small_medium");
  expect(size(2.1)).toBe("medium");
  expect(size(4.6)).toBe("very_large_extreme");
  expect(size(6.2)).toBe("extreme");
});

test("passes the victims as persons for the incident layer", () => {
  expect(
    avyrefPersons([
      { id: "v1", anonymousVictimIdentifier: "Person A" },
      { id: "v2", anonymousVictimIdentifier: "  " },
      { id: "v3" },
    ] as Parameters<typeof avyrefPersons>[0]),
  ).toEqual([
    { personId: "v1", label: "Person A" },
    { personId: "v2", label: undefined },
    { personId: "v3", label: undefined },
  ]);
  expect(avyrefPersons(null)).toEqual([]);
});
