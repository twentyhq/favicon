import sharp from 'sharp';

import { MAX_DECODED_IMAGE_PIXELS } from '../favicon.constants';
import { ImageManipulation } from './image-manipulation';

const ICO_HEADER_LENGTH = 6;
const ICO_ENTRY_LENGTH = 16;
const ICO_MAX_BMP_PIXELS = 256 * 256;

// A small file can decode to gigabytes, so the pixel count is read from the
// headers before anything is handed to sharp or to the ico-to-png fallback.
export const assertImageIsSafeToDecode = async (
  buffer: Buffer,
): Promise<void> => {
  const pixels = await countPixelsToDecode(buffer);

  if (pixels > MAX_DECODED_IMAGE_PIXELS) {
    throw new Error(
      `Image is too large to decode: ${pixels} pixels, maximum is ${MAX_DECODED_IMAGE_PIXELS}`,
    );
  }
};

const countPixelsToDecode = async (buffer: Buffer): Promise<number> => {
  if (ImageManipulation.isPNGFile(buffer)) {
    return countPngPixels(buffer);
  }

  if (ImageManipulation.isIcoFile(buffer)) {
    return countIcoPixels(buffer);
  }

  const { format, width, height } = await sharp(buffer, {
    limitInputPixels: false,
  }).metadata();

  // sharp scales the vector part while rendering, but decodes embedded images
  // at their full size.
  return format === 'svg' ? countPixelsEmbeddedInSvg(buffer) : width * height;
};

const countPngPixels = (buffer: Buffer): number =>
  buffer.readUInt32BE(16) * buffer.readUInt32BE(20);

const countIcoPixels = (buffer: Buffer): number => {
  const entryCount = buffer.readUInt16LE(4);
  let pixels = 0;

  for (let index = 0; index < entryCount; index++) {
    const entryOffset = ICO_HEADER_LENGTH + index * ICO_ENTRY_LENGTH;
    const image = buffer.subarray(buffer.readUInt32LE(entryOffset + 12));

    pixels += ImageManipulation.isPNGFile(image)
      ? countPngPixels(image)
      : ICO_MAX_BMP_PIXELS;
  }

  return pixels;
};

const countPixelsEmbeddedInSvg = async (buffer: Buffer): Promise<number> => {
  const embeddedImages = buffer
    .toString('utf-8')
    .matchAll(/data:[^,"']*;base64,([^"')]*)/gi);
  let pixels = 0;

  for (const [, base64] of embeddedImages) {
    const image = Buffer.from(base64.replace(/&#\w+;/g, ''), 'base64');

    pixels += await countPixelsToDecode(image).catch(() => 0);
  }

  return pixels;
};
