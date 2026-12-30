import { formatFriendlySupabaseError, supabase, SUPABASE_BUCKETS } from './supabase';
import { processImageFile } from './constants';

type BucketKey = keyof typeof SUPABASE_BUCKETS;

function inferBucket(storagePath: string): { bucket: string; path: string } {
  const clean = storagePath.replace(/^\/+/, '');
  const [first, ...rest] = clean.split('/');
  const mapped: Record<string, BucketKey> = {
    avatars: 'avatars',
    covers: 'avatars',
    users: 'avatars',
    posts: 'posts',
    ads: 'posts',
    marketplace: 'marketplace',
    market: 'marketplace',
    products: 'marketplace',
    agents: 'agents',
    messages: 'messages',
    chats: 'messages',
  };
  const bucketKey = mapped[first] || 'posts';
  const filePath = rest.length > 0 ? rest.join('/') : clean;
  return { bucket: SUPABASE_BUCKETS[bucketKey], path: filePath };
}

/**
 * Compresses and uploads an image to the corresponding Supabase Storage bucket.
 * Storage policies enforce that path starts with `${auth.uid()}/` (or `${convId}/` for messages).
 */
export async function uploadImageAsset(
  file: File,
  storagePath: string,
  maxWidth = 900,
  explicitBucket?: BucketKey
): Promise<string> {
  const { blob, contentType } = await processImageFile(file, maxWidth, 0.78);
  const inferred = inferBucket(storagePath);
  const bucket = explicitBucket ? SUPABASE_BUCKETS[explicitBucket] : inferred.bucket;
  const path = explicitBucket ? storagePath.replace(/^\/+/, '') : inferred.path;

  const { error: uploadError } = await supabase.storage.from(bucket).upload(path, blob, {
    contentType,
    cacheControl: '3600',
    upsert: true,
  });

  if (uploadError) {
    throw new Error(formatFriendlySupabaseError(uploadError));
  }

  if (bucket === SUPABASE_BUCKETS.messages) {
    const { data: signed, error: signErr } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, 60 * 60 * 24 * 365);
    if (signErr || !signed?.signedUrl) {
      throw new Error(formatFriendlySupabaseError(signErr || 'Could not generate secure image link.'));
    }
    return signed.signedUrl;
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadVoiceBlob(
  blob: Blob,
  storagePath: string,
  explicitBucket: BucketKey = 'messages'
): Promise<string> {
  if (blob.size > 4 * 1024 * 1024) {
    throw new Error('Voice note is too long. Please keep recordings under 60 seconds.');
  }
  const bucket = SUPABASE_BUCKETS[explicitBucket];
  const path = storagePath.replace(/^\/+/, '');
  const contentType = blob.type || 'audio/webm';

  const { error: uploadError } = await supabase.storage.from(bucket).upload(path, blob, {
    contentType,
    cacheControl: '3600',
    upsert: true,
  });
  if (uploadError) {
    throw new Error(formatFriendlySupabaseError(uploadError));
  }

  if (bucket === SUPABASE_BUCKETS.messages) {
    const { data: signed, error: signErr } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, 60 * 60 * 24 * 365);
    if (signErr || !signed?.signedUrl) {
      throw new Error(formatFriendlySupabaseError(signErr || 'Could not generate secure audio link.'));
    }
    return signed.signedUrl;
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

export async function deleteStorageAsset(bucket: BucketKey, path: string): Promise<void> {
  const { error } = await supabase.storage.from(SUPABASE_BUCKETS[bucket]).remove([path.replace(/^\/+/, '')]);
  if (error) {
    throw new Error(formatFriendlySupabaseError(error));
  }
}
