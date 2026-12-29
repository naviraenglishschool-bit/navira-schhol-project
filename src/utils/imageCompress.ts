/**
 * Compresses and center-crops an uploaded image into a compact square passport JPEG
 * data URL suitable for storing securely inside Firestore staffPhotos documents.
 */
export async function compressProfilePhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Image is too large. Please choose a photo under 12 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load the selected image.'));
    el.src = dataUrl;
  });

  const attempts = [
    { size: 320, quality: 0.8 },
    { size: 280, quality: 0.72 },
    { size: 240, quality: 0.62 },
    { size: 200, quality: 0.55 },
  ];

  const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - minSide) / 2));
  const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - minSide) / 2));

  for (const { size, quality } of attempts) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image compression is not supported in this browser.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
    const out = canvas.toDataURL('image/jpeg', quality);
    if (out.length <= 150000) {
      return out;
    }
  }

  throw new Error('Could not compress this photo small enough. Please choose a simpler portrait photo.');
}
