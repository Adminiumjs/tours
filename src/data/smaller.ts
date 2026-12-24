/**
 * A photo as a page needs it, made before it is sent: upright, and at most 2048 pixels on its longest side. Phones take
 * twenty-four million pixels and more; Adminium makes no small copy of those, and every list would load the whole photo.
 */
export const LONGEST_SIDE = 2048;

/** A JPEG stays a JPEG, a PNG a PNG. One that is small already, or that this browser can't unpack, comes back as it was. */
export async function smaller(file: File, side = LONGEST_SIDE): Promise<File> {
  if (typeof createImageBitmap !== "function") return file;
  let picture: ImageBitmap | undefined;
  try {
    // A phone writes down which way it was held; drawn like this, the picture stands upright without that note.
    picture = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = side / Math.max(picture.width, picture.height);
    if (!(scale < 1)) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const context = canvas.getContext("2d");
    if (context === null) return file;
    context.imageSmoothingQuality = "high";
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const made = await new Promise<Blob | null>((done) => canvas.toBlob(done, file.type, 0.85));
    // Some phones hold on to a canvas for long, and there may be four of them.
    canvas.width = canvas.height = 0;
    return made === null || made.type !== file.type ? file : new File([made], file.name, { type: file.type });
  } catch {
    return file;
  } finally {
    picture?.close();
  }
}
