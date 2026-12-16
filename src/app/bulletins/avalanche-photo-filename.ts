import z from "zod/v4";

import { BulletinPhotoModel } from "../models/bulletin-photo.model";
import { ExifTag, readExifText } from "../shared/exif";

export interface PhotoFilenameMetadata {
  date?: string;
  locationName?: string;
  copyright?: string;
  /** Micro region name (German) or ID, as written in the file name. */
  microRegion?: string;
}

/** Marks the person as observer of the LWD Tirol: `(B)`, formerly `(Beobachter)`. */
const OBSERVER_MARKER = /\s*\((?:B|Beobachter)\)/g;

/**
 * Parses photo metadata from a file name following the naming convention
 * `<YYYY-MM-DD> <location> [<micro region> - <name> (B)] (<n>)_c.<ext>`,
 * e.g. `2026-11-29 Astenau Alm [Brandenberger Alpen - Michael Gasteiger (B)] (1)_c.jpg`.
 *
 * - The micro region is the German name or, if it has no known name, the ID. It is missing if the place is
 *   in no micro region. Some region names contain ` - ` themselves (`Kühtai - Geigenkamm`).
 * - `(B)` (observer) and `_c` (output of the copyright tab) are optional and dropped.
 * - Older names are recognized as well: `[<name>-<micro region>]`, `(Beobachter)` and `_copyright_resized`.
 *
 * Every part is optional, but either the date or the brackets must be present; parts that cannot be found
 * are left undefined.
 *
 * @param isMicroRegion Whether a text is a known micro region name or ID. Used to tell the micro region
 *   apart from the name, as both may contain hyphens.
 */
export function parsePhotoFilename(
  filename: string,
  isMicroRegion: (nameOrId: string) => boolean = () => false,
): PhotoFilenameMetadata {
  const name = filename
    .normalize("NFC") // file names from macOS may be decomposed (NFD), unlike the region names
    .replace(/\.[^.\s]+$/, "") // extension
    .replace(/(?:_c|_copyright_resized)$/, "")
    .replace(/\s*\(\d+\)$/, "") // number, e.g. " (1)"
    .trim();
  const match = /^(?:(\d{4}-\d{2}-\d{2})\s*)?([^[]*?)\s*(?:\[([^\]]*)\])?$/.exec(name);
  // without date and brackets, the file name does not follow the convention (e.g. `IMG_1234.jpg`)
  if (!match || (match[1] === undefined && match[3] === undefined)) {
    return {};
  }
  const [, date, locationName, bracket] = match;
  return {
    date: date && z.iso.date().safeParse(date).success ? date : undefined,
    locationName: locationName || undefined,
    ...(bracket !== undefined ? parseBracket(bracket, isMicroRegion) : {}),
  };
}

function parseBracket(
  bracket: string,
  isMicroRegion: (nameOrId: string) => boolean,
): Pick<PhotoFilenameMetadata, "copyright" | "microRegion"> {
  const text = bracket.replace(OBSERVER_MARKER, "").trim();
  const split = (at: number, separator: string, regionFirst: boolean) => {
    const [first, second] = [text.slice(0, at).trim(), text.slice(at + separator.length).trim()];
    return regionFirst ? { microRegion: first, copyright: second } : { microRegion: second, copyright: first };
  };
  // Current format `<micro region> - <name>`: the last " - ", as region names may contain " - " themselves.
  const separator = text.lastIndexOf(" - ");
  const current = separator !== -1 ? split(separator, " - ", true) : undefined;
  // Older format `<name>-<micro region>`: as both may contain hyphens, every hyphen is a candidate.
  const older = [...text.matchAll(/-/g)].map((m) => split(m.index, "-", false));
  const known = [current, ...older].find((candidate) => candidate && isMicroRegion(candidate.microRegion));
  const result = known ?? current ?? { copyright: text, microRegion: undefined };
  return { copyright: result.copyright || undefined, microRegion: result.microRegion || undefined };
}

export interface MicroRegionNames {
  /** IDs of the micro regions that can be selected for the photo. */
  selectable: string[];
  /** Region names by ID: the German ones used in file names, and those shown in the UI. */
  names: Record<string, string>[];
}

/**
 * Fills the photo's empty fields from the file, existing values are kept:
 * - micro region and copyright from the EXIF fields `ImageDescription` (micro region ID) and `Copyright`,
 * - otherwise, and for date and location, from the file name (see `parsePhotoFilename`).
 *
 * The micro region is only set if it is one of `regions.selectable`.
 */
export async function prefillPhotoFromFile(photo: BulletinPhotoModel, file: File, regions: MicroRegionNames) {
  const isMicroRegion = (nameOrId: string) =>
    regions.names.some((names) => nameOrId in names || Object.values(names).includes(nameOrId));
  const fromName = parsePhotoFilename(file.name, isMicroRegion);
  const exif = await readExifText(file, [ExifTag.ImageDescription, ExifTag.Copyright]);
  // ImageDescription may also contain text from the camera, e.g. "OLYMPUS DIGITAL CAMERA"
  const exifRegionId = regions.selectable.find((id) => id === exif.get(ExifTag.ImageDescription));
  const filenameRegionId = regions.selectable.find(
    (id) => id === fromName.microRegion || regions.names.some((names) => names[id] === fromName.microRegion),
  );

  photo.date ||= fromName.date;
  photo.locationName ||= fromName.locationName;
  photo.copyright ||= exif.get(ExifTag.Copyright) ?? fromName.copyright;
  photo.microRegionId ||= exifRegionId ?? filenameRegionId;
}
