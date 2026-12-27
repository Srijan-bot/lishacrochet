// Makes photos small in the browser, because phones take 5 MB pictures and buyers are on mobile data.
const draw = (bitmap, longest, type) => {
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return new Promise((ok) => canvas.toBlob(ok, type, 0.82))
}

/** Returns the photo in the two sizes the shop keeps. */
export const shrink = async (file) => {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This photo type cannot be opened here. Try a JPG or PNG.')
  })
  let large = await draw(bitmap, 1600, 'image/webp')
  // Safari cannot write WebP and quietly returns a PNG, so ask it for a JPEG.
  if (large.type !== 'image/webp') large = await draw(bitmap, 1600, 'image/jpeg')
  return { large, small: await draw(bitmap, 640, large.type) }
}
