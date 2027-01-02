import sharp from 'sharp';

import { assertImageIsSafeToDecode } from './assert-image-is-safe-to-decode';

const createPng = (size: number) =>
  sharp({
    create: { width: size, height: size, channels: 3, background: '#f00' },
  })
    .png()
    .toBuffer();

// Only the header is read, so the rest of the file can be left out.
const createPngHeader = (size: number) => {
  const header = Buffer.from(
    '89504e470d0a1a0a0000000d49484452'.padEnd(66, '0'),
    'hex',
  );

  header.writeUInt32BE(size, 16);
  header.writeUInt32BE(size, 20);

  return header;
};

const createIco = (image: Buffer) => {
  const header = Buffer.alloc(22);

  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header.writeUInt32LE(image.length, 14);
  header.writeUInt32LE(header.length, 18);

  return Buffer.concat([header, image]);
};

const createSvg = (images: Buffer[], size = 100) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size}" height="${size}">${images
      .map(
        (image) =>
          `<image width="100" height="100" xlink:href="data:image/png;base64,${image
            .toString('base64')
            .replace(/(.{76})/g, '$1&#10;')}"/>`,
      )
      .join('')}</svg>`,
  );

describe('assertImageIsSafeToDecode', () => {
  it.each([
    ['a PNG', () => createPng(512)],
    ['an ICO', async () => createIco(await createPng(256))],
    ['an SVG with an image', async () => createSvg([await createPng(512)])],
    ['a large vector SVG', async () => createSvg([], 20_000)],
  ])('accepts %s', async (_, createImage) => {
    await expect(
      assertImageIsSafeToDecode(await createImage()),
    ).resolves.toBeUndefined();
  });

  it.each([
    ['a PNG', async () => createPngHeader(5000)],
    ['a PNG above the sharp limit', async () => createPngHeader(17_000)],
    ['an ICO', async () => createIco(createPngHeader(5000))],
    [
      'a JPEG',
      async () =>
        sharp(await createPng(5000))
          .jpeg()
          .toBuffer(),
    ],
    ['an SVG', async () => createSvg([createPngHeader(5000)])],
    [
      'an SVG with several images',
      async () => createSvg([createPngHeader(3000), createPngHeader(3000)]),
    ],
  ])('rejects %s with too many pixels', async (_, createImage) => {
    await expect(
      assertImageIsSafeToDecode(await createImage()),
    ).rejects.toThrow('too large to decode');
  });
});
