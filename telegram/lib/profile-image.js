const sizes = {
  avatar: { width: 240, height: 240, bytes: 65536 },
  portada: { width: 1200, height: 450, bytes: 190000 },
};

export async function normalizeProfileImage(kind, value) {
  if (value === null) return null;
  const size = sizes[kind];
  const mime = "data:image/jpeg;base64,";
  if (!size || typeof value !== "string" || !value.startsWith(mime)
    || value.length > mime.length + 4 * Math.ceil(size.bytes / 3)) throw new Error("Imagen inválida.");
  const payload = value.slice(mime.length);
  const input = Buffer.from(payload, "base64");
  if (input.length > size.bytes || input.toString("base64") !== payload
    || input[0] !== 0xff || input[1] !== 0xd8 || input[2] !== 0xff) throw new Error("Imagen inválida.");

  const { default: sharp } = await import("sharp");
  const image = sharp(input, { limitInputPixels: size.width * size.height, failOn: "warning" });
  const metadata = await image.metadata();
  if (metadata.format !== "jpeg" || metadata.width !== size.width || metadata.height !== size.height) {
    throw new Error("Dimensiones de imagen inválidas.");
  }
  // Regenerate the image as JPEG. Sharp drops metadata by default.
  let output = await image.clone().jpeg({ quality: 80 }).toBuffer();
  if (output.length > size.bytes) output = await image.jpeg({ quality: 58 }).toBuffer();
  if (output.length > size.bytes) throw new Error("Imagen demasiado pesada.");
  return output.toString("base64");
}
