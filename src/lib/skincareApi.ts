import { auth } from './firebase';
import type {
  ExtractedProductData,
  SkincareAssistantMessage,
  SkincareMimeType,
  SkincarePhotoLabel,
} from '../types/skincare';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to use skincare AI features.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    // Non-JSON response
  }
  if (!res.ok) {
    const msg =
      typeof payload === 'object' && payload !== null && 'error' in payload
        ? String((payload as { error?: unknown }).error)
        : `Request failed (${res.status}).`;
    throw new Error(msg);
  }
  return payload as T;
}

export async function extractProductFromPhotos(
  images: Array<{ mimeType: SkincareMimeType; dataBase64: string; label: SkincarePhotoLabel }>
): Promise<ExtractedProductData> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/skincare/extract-product', {
    method: 'POST',
    headers,
    body: JSON.stringify({ images }),
  });
  return parseApiResponse<ExtractedProductData>(res);
}

export async function askIngredientAssistant(params: {
  messages: SkincareAssistantMessage[];
  productsContext: string;
}): Promise<{ reply: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/skincare/analyze-ingredients', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return parseApiResponse<{ reply: string }>(res);
}
