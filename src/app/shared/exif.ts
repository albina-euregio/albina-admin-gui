/** EXIF tags (IFD0, type ASCII) read by `readExifText`. */
export const ExifTag = {
  ImageDescription: 0x010e,
  Copyright: 0x8298,
} as const;

/** The EXIF segment (APP1) is near the start of a JPEG, which is all that is read. */
const MAX_HEADER_BYTES = 256 * 1024;

/**
 * Reads the given ASCII tags from the IFD0 of a JPEG's EXIF data.
 * Tags that are missing or empty are left out; files that are no JPEG or have no EXIF data give an empty result.
 */
export async function readExifText(file: Blob, tags: number[]): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  try {
    const view = new DataView(await file.slice(0, MAX_HEADER_BYTES).arrayBuffer());
    const tiff = findExifTiffHeader(view);
    if (tiff === undefined) {
      return result;
    }
    const littleEndian = view.getUint16(tiff) === 0x4949; // "II", otherwise "MM"
    const ifd0 = tiff + view.getUint32(tiff + 4, littleEndian);
    const entryCount = view.getUint16(ifd0, littleEndian);
    for (let i = 0; i < entryCount; i++) {
      const entry = ifd0 + 2 + i * 12;
      const tag = view.getUint16(entry, littleEndian);
      const type = view.getUint16(entry + 2, littleEndian);
      if (!tags.includes(tag) || type !== 2 /* ASCII */) {
        continue;
      }
      const count = view.getUint32(entry + 4, littleEndian);
      // values of up to 4 bytes are stored in the entry itself, longer ones at an offset from the TIFF header
      const start = count <= 4 ? entry + 8 : tiff + view.getUint32(entry + 8, littleEndian);
      const bytes = new Uint8Array(view.buffer, start, Math.min(count, view.byteLength - start));
      // NUL-terminated; Copyright may hold "photographer\0editor", of which the photographer is used.
      // Decoded as UTF-8 as written by most tools, which also covers plain ASCII.
      const text = new TextDecoder().decode(bytes).split("\0")[0].trim();
      if (text) {
        result.set(tag, text);
      }
    }
  } catch (error) {
    // truncated or malformed EXIF data
    console.warn("Failed to read EXIF data", error);
  }
  return result;
}

/** Returns the offset of the TIFF header inside the JPEG's EXIF segment. */
function findExifTiffHeader(view: DataView): number | undefined {
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8 /* SOI */) {
    return undefined;
  }
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset);
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda /* SOS: image data follows */) {
      return undefined;
    }
    const isApp1 = marker === 0xffe1;
    if (isApp1 && offset + 10 <= view.byteLength && view.getUint32(offset + 4) === 0x45786966 /* "Exif" */) {
      return offset + 10; // marker, size, "Exif\0\0"
    }
    offset += 2 + view.getUint16(offset + 2);
  }
  return undefined;
}
