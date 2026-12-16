import { expect, test } from "@playwright/test";

import { parsePhotoFilename, prefillPhotoFromFile } from "../src/app/bulletins/avalanche-photo-filename";
import { BulletinPhotoSchema } from "../src/app/models/bulletin-photo.model";
import { ExifTag, readExifText } from "../src/app/shared/exif";

const regionNamesDe: Record<string, string> = {
  "AT-07-02-01": "Brandenberger Alpen",
  "AT-07-14-04": "Kühtai - Geigenkamm",
  "AT-07-23": "Zillertaler Alpen Nordost",
};
const isMicroRegion = (nameOrId: string) =>
  nameOrId in regionNamesDe || Object.values(regionNamesDe).includes(nameOrId);

/** Builds a minimal JPEG whose EXIF IFD0 holds the given ASCII tags. */
function jpegWithExif(tags: [number, string][], littleEndian = true): Blob {
  const encoder = new TextEncoder();
  const values = tags.map(([, text]) => encoder.encode(text + "\0"));
  const entriesEnd = 8 + 2 + tags.length * 12 + 4;
  const dataLength = values.reduce((sum, value) => sum + (value.length > 4 ? value.length : 0), 0);
  const tiff = new DataView(new ArrayBuffer(entriesEnd + dataLength));
  tiff.setUint16(0, littleEndian ? 0x4949 : 0x4d4d);
  tiff.setUint16(2, 42, littleEndian);
  tiff.setUint32(4, 8, littleEndian); // IFD0 offset
  tiff.setUint16(8, tags.length, littleEndian);
  let dataOffset = entriesEnd;
  tags.forEach(([tag], i) => {
    const entry = 10 + i * 12;
    const value = values[i];
    tiff.setUint16(entry, tag, littleEndian);
    tiff.setUint16(entry + 2, 2, littleEndian); // ASCII
    tiff.setUint32(entry + 4, value.length, littleEndian);
    if (value.length <= 4) {
      new Uint8Array(tiff.buffer, entry + 8, value.length).set(value);
    } else {
      tiff.setUint32(entry + 8, dataOffset, littleEndian);
      new Uint8Array(tiff.buffer, dataOffset, value.length).set(value);
      dataOffset += value.length;
    }
  });
  const app1Header = new DataView(new ArrayBuffer(10));
  app1Header.setUint16(0, 0xffe1);
  app1Header.setUint16(2, 2 + 6 + tiff.byteLength);
  new Uint8Array(app1Header.buffer, 4, 6).set(encoder.encode("Exif\0\0"));
  return new Blob([
    new Uint8Array([0xff, 0xd8]), // SOI
    app1Header.buffer,
    tiff.buffer,
    new Uint8Array([0xff, 0xda, 0x00, 0x02]), // SOS
  ]);
}

test.describe("parsePhotoFilename", () => {
  test("parses the current naming convention", () => {
    expect(
      parsePhotoFilename(
        "2026-11-29 Astenau Alm [Brandenberger Alpen - Michael Gasteiger (B)] (1)_c.jpg",
        isMicroRegion,
      ),
    ).toEqual({
      date: "2026-11-29",
      locationName: "Astenau Alm",
      microRegion: "Brandenberger Alpen",
      copyright: "Michael Gasteiger",
    });
  });

  test("keeps ' - ' inside micro region names", () => {
    expect(parsePhotoFilename("2026-01-05 Kühtai [Kühtai - Geigenkamm - Max Muster (B)]_c.jpg", isMicroRegion)).toEqual(
      {
        date: "2026-01-05",
        locationName: "Kühtai",
        microRegion: "Kühtai - Geigenkamm",
        copyright: "Max Muster",
      },
    );
  });

  test("matches decomposed (NFD) file names", () => {
    const filename = "2026-01-05 Kühtai [Kühtai - Geigenkamm - Max Muster]_c.jpg".normalize("NFD");
    expect(parsePhotoFilename(filename, isMicroRegion)).toMatchObject({
      locationName: "Kühtai",
      microRegion: "Kühtai - Geigenkamm",
    });
  });

  test("accepts micro region IDs", () => {
    expect(parsePhotoFilename("2026-01-05 Somewhere [AT-07-23 - Max Muster].jpg", isMicroRegion)).toMatchObject({
      microRegion: "AT-07-23",
      copyright: "Max Muster",
    });
    expect(parsePhotoFilename("2024-02-01 Somewhere [Max Muster-AT-07-23].jpg", isMicroRegion)).toMatchObject({
      microRegion: "AT-07-23",
      copyright: "Max Muster",
    });
  });

  test("parses the older naming convention", () => {
    expect(
      parsePhotoFilename(
        "2024-02-01 Hintertux [Anna-Lena Muster-Zillertaler Alpen Nordost (Beobachter)] (2)_copyright_resized.jpg",
        isMicroRegion,
      ),
    ).toEqual({
      date: "2024-02-01",
      locationName: "Hintertux",
      microRegion: "Zillertaler Alpen Nordost",
      copyright: "Anna-Lena Muster",
    });
  });

  test("falls back to the current format for unknown micro regions", () => {
    expect(parsePhotoFilename("2026-01-05 Somewhere [Unknown Region - Max Muster].jpg")).toMatchObject({
      microRegion: "Unknown Region",
      copyright: "Max Muster",
    });
  });

  test("treats a bracket without separator as name only", () => {
    expect(parsePhotoFilename("2026-01-05 Somewhere [Max Muster (B)].jpg", isMicroRegion)).toEqual({
      date: "2026-01-05",
      locationName: "Somewhere",
      microRegion: undefined,
      copyright: "Max Muster",
    });
  });

  test("parses names without date or without brackets", () => {
    expect(parsePhotoFilename("Astenau Alm [Max Muster].jpg")).toEqual({
      date: undefined,
      locationName: "Astenau Alm",
      microRegion: undefined,
      copyright: "Max Muster",
    });
    expect(parsePhotoFilename("2026-11-29 Astenau Alm.jpg")).toEqual({
      date: "2026-11-29",
      locationName: "Astenau Alm",
    });
  });

  test("drops invalid dates", () => {
    expect(parsePhotoFilename("2026-13-45 Astenau Alm.jpg")).toEqual({
      date: undefined,
      locationName: "Astenau Alm",
    });
  });

  test("ignores names not following the convention", () => {
    expect(parsePhotoFilename("IMG_1234.jpg")).toEqual({});
    expect(parsePhotoFilename("Skitour mit Freunden.jpeg")).toEqual({});
  });
});

test.describe("readExifText", () => {
  for (const littleEndian of [true, false]) {
    test(`reads ASCII tags (${littleEndian ? "little" : "big"} endian)`, async () => {
      const file = jpegWithExif(
        [
          [ExifTag.ImageDescription, "AT-07-23"],
          [ExifTag.Copyright, "Max Müller\0Editor"],
        ],
        littleEndian,
      );
      const exif = await readExifText(file, [ExifTag.ImageDescription, ExifTag.Copyright]);
      expect(Object.fromEntries(exif)).toEqual({
        [ExifTag.ImageDescription]: "AT-07-23",
        [ExifTag.Copyright]: "Max Müller",
      });
    });
  }

  test("reads values stored inside the entry", async () => {
    const exif = await readExifText(jpegWithExif([[ExifTag.Copyright, "Max"]]), [ExifTag.Copyright]);
    expect(exif.get(ExifTag.Copyright)).toBe("Max");
  });

  test("reads only the requested, non-empty tags", async () => {
    const file = jpegWithExif([
      [ExifTag.ImageDescription, "  "],
      [ExifTag.Copyright, "Max Muster"],
    ]);
    expect(Object.fromEntries(await readExifText(file, [ExifTag.ImageDescription]))).toEqual({});
  });

  test("returns nothing for other or malformed files", async () => {
    expect((await readExifText(new Blob(["not a jpeg"]), [ExifTag.Copyright])).size).toBe(0);
    expect((await readExifText(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xda])]), [ExifTag.Copyright])).size).toBe(
      0,
    );
    const truncated = (await jpegWithExif([[ExifTag.Copyright, "Max Muster"]]).arrayBuffer()).slice(0, 24);
    expect((await readExifText(new Blob([truncated]), [ExifTag.Copyright])).size).toBe(0);
  });
});

test.describe("prefillPhotoFromFile", () => {
  const regions = {
    selectable: ["AT-07-02-01", "AT-07-14-04", "AT-07-23"],
    names: [regionNamesDe, { "AT-07-02-01": "Alpi di Brandenberg" }],
  };
  const filename = "2026-11-29 Astenau Alm [Brandenberger Alpen - Michael Gasteiger (B)] (1)_c.jpg";

  test("fills empty fields from the file name", async () => {
    const photo = BulletinPhotoSchema.parse({ url: "" });
    await prefillPhotoFromFile(photo, new File(["not a jpeg"], filename), regions);
    expect(photo).toMatchObject({
      date: "2026-11-29",
      locationName: "Astenau Alm",
      copyright: "Michael Gasteiger",
      microRegionId: "AT-07-02-01",
    });
  });

  test("prefers EXIF over the file name", async () => {
    const photo = BulletinPhotoSchema.parse({ url: "" });
    const exif = jpegWithExif([
      [ExifTag.ImageDescription, "AT-07-23"],
      [ExifTag.Copyright, "Max Muster"],
    ]);
    await prefillPhotoFromFile(photo, new File([exif], filename), regions);
    expect(photo).toMatchObject({ copyright: "Max Muster", microRegionId: "AT-07-23" });
  });

  test("ignores EXIF descriptions that are no selectable micro region", async () => {
    const photo = BulletinPhotoSchema.parse({ url: "" });
    const exif = jpegWithExif([[ExifTag.ImageDescription, "OLYMPUS DIGITAL CAMERA"]]);
    await prefillPhotoFromFile(photo, new File([exif], filename), regions);
    expect(photo.microRegionId).toBe("AT-07-02-01");
  });

  test("keeps existing values", async () => {
    const photo = BulletinPhotoSchema.parse({
      url: "",
      date: "2026-01-01",
      locationName: "Elsewhere",
      copyright: "Someone",
      microRegionId: "AT-07-23",
    });
    await prefillPhotoFromFile(photo, new File(["not a jpeg"], filename), regions);
    expect(photo).toMatchObject({
      date: "2026-01-01",
      locationName: "Elsewhere",
      copyright: "Someone",
      microRegionId: "AT-07-23",
    });
  });

  test("leaves the micro region empty if it is not selectable", async () => {
    const photo = BulletinPhotoSchema.parse({ url: "" });
    await prefillPhotoFromFile(photo, new File(["not a jpeg"], filename), { ...regions, selectable: ["AT-07-23"] });
    expect(photo.microRegionId).toBeUndefined();
  });
});
