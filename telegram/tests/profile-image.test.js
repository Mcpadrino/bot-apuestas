import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { normalizeProfileImage } from "../lib/profile-image.js";

const jpeg = (width, height) => sharp({ create: { width, height, channels: 3, background: "#136487" } })
  .keepMetadata().withExif({ IFD0: { Artist: "Identidad ficticia" } }).jpeg().toBuffer();
const inline = value => "data:image/jpeg;base64," + value.toString("base64");

test("avatar y portada requieren dimensiones acotadas y se regeneran sin metadatos", async () => {
  for (const [op, width, height] of [["avatar",240,240], ["portada",1200,450]]) {
    const input = await jpeg(width, height);
    assert.ok((await sharp(input).metadata()).exif);
    const content = await normalizeProfileImage(op, inline(input));
    const info = await sharp(Buffer.from(content, "base64")).metadata();
    assert.equal(info.format, "jpeg");
    assert.equal(info.width, width);
    assert.equal(info.height, height);
    assert.equal(info.exif, undefined);
  }
  assert.equal(await normalizeProfileImage("portada", null), null);
  await assert.rejects(normalizeProfileImage("avatar", inline(await jpeg(241,240))));
  await assert.rejects(normalizeProfileImage("avatar", inline(Buffer.from([255,216,255,1,255,217]))));
  await assert.rejects(normalizeProfileImage("avatar", "data:image/svg+xml;base64,AA=="));
  await assert.rejects(normalizeProfileImage("avatar", inline(Buffer.alloc(65537))));
});
