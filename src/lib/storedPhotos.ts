// ============================================================
// Сховище фото порталу: `photoStore` зі справжнім входом і браузером
// (ADR-0277). Уся логіка — там; тут лише те, чого тест не має.
// ============================================================
import { shrinkPhoto } from './photoShrink';
import { createPhotoStore } from './photoStore';
import { supabase } from './supabase';

export const storedPhotos = createPhotoStore({
  baseUrl: () => import.meta.env.VITE_SUPABASE_URL as string | undefined,
  apiKey: () => import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined,
  // `getSession` сам оновлює токен, якщо той скінчився.
  accessToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
  fetch: (input, init) => fetch(input, init),
  shrink: shrinkPhoto,
  // На сторінці без https (`http://192.168…` під час розробки) його нема.
  caches: () => (typeof caches === 'undefined' ? undefined : caches),
  createUrl: (blob) => URL.createObjectURL(blob),
  revokeUrl: (url) => URL.revokeObjectURL(url),
});
