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

export async function normalizeCommunityImage(value) {
  if (typeof value !== "string" || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
    || value.length>590000) throw new Error("Imagen inválida.");
  const input=Buffer.from(value.slice("data:image/jpeg;base64,".length),"base64");
  if (input[0]!==255 || input[1]!==216 || input[2]!==255) throw new Error("Imagen inválida.");
  const {default:sharp}=await import("sharp");
  const image=sharp(input,{limitInputPixels:1080*1080,failOn:"warning"}).resize({
    width:960,height:960,fit:"inside",withoutEnlargement:true,
  });
  let jpeg=await image.clone().jpeg({quality:76}).toBuffer();
  if (jpeg.length>180000) jpeg=await image.jpeg({quality:56}).toBuffer();
  if (jpeg.length>180000) throw new Error("Imagen demasiado pesada.");
  return jpeg.toString("base64");
}
