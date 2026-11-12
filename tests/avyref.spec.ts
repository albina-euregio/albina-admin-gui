import { test, expect } from "@playwright/test";

import { AvyrefCollection, avyrefEmbedUrl, getAvyref, isAvyrefPhoto, withAvyref } from "../src/app/incidents/avyref";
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
  expect(avyrefEmbedUrl("https://avyref.example.org/")?.href).toBe("https://avyref.example.org/?embed=");
  expect(avyrefEmbedUrl("")).toBeUndefined();
  expect(avyrefEmbedUrl("not a url")).toBeUndefined();
});
