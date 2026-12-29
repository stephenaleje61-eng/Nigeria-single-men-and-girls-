import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';
import { processImageFile } from './constants';

/**
 * Uploads an image safely to Firebase Storage if enabled/accessible,
 * falling back to a size-capped compressed JPEG data URL (<= 220KB) so
 * uploads stay reliable in preview environments without blocking users.
 */
export async function uploadImageAsset(
  file: File,
  storagePath: string,
  maxWidth = 900
): Promise<string> {
  const { dataUrl, blob, contentType } = await processImageFile(file, maxWidth, 0.78);
  try {
    const storageRef = ref(storage, storagePath);
    await uploadBytes(storageRef, blob, { contentType });
    const downloadUrl = await getDownloadURL(storageRef);
    return downloadUrl;
  } catch {
    if (dataUrl.length > 320000) {
      const tighter = await processImageFile(file, 640, 0.62);
      if (tighter.dataUrl.length > 320000) {
        throw new Error('Image is too large after compression. Please pick a smaller image.');
      }
      return tighter.dataUrl;
    }
    return dataUrl;
  }
}

export async function uploadVoiceBlob(blob: Blob, storagePath: string): Promise<string> {
  if (blob.size > 4 * 1024 * 1024) {
    throw new Error('Voice note is too long. Please keep recordings under 60 seconds.');
  }
  try {
    const storageRef = ref(storage, storagePath);
    await uploadBytes(storageRef, blob, { contentType: blob.type || 'audio/webm' });
    return await getDownloadURL(storageRef);
  } catch {
    if (blob.size > 260000) {
      throw new Error('Voice note is too large for inline fallback. Record a shorter clip (under 15 seconds) or enable Firebase Storage.');
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not process voice note.'));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
  }
}
