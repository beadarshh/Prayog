import "server-only";
import { authClient } from "./auth";

// Uploaded files go to Supabase Storage as the signed-in user; db/prayog/storage.sql decides who may add what.
const PUBLIC = "prayog";
const PRIVATE = "prayog-private";
const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "application/pdf": "pdf" };

export class UploadRefused extends Error {}

export const publicUrl = (path: string | null | undefined) => (path ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${PUBLIC}/${path}` : undefined);

// Saves a file sent by the browser as a data URL and returns its path. Returns undefined when it is not a new upload.
export async function saveFile(folder: string, data: string | undefined, isPrivate = false) {
  const match = /^data:([\w/+.-]+);base64,(.+)$/.exec(data ?? "");
  if (!match) return undefined;
  const [, type, body] = match;
  const bytes = Buffer.from(body, "base64");
  if (!TYPES[type]) throw new UploadRefused("Only PNG, JPEG, WebP and PDF files are accepted.");
  if (bytes.length > 4_000_000) throw new UploadRefused("The file is larger than 4 MB.");
  const path = `${folder}/${crypto.randomUUID()}.${TYPES[type]}`;
  const { error } = await (await authClient()).storage.from(isPrivate ? PRIVATE : PUBLIC).upload(path, bytes, { contentType: type });
  if (error) {
    console.error(error.message);
    throw new UploadRefused("The file could not be uploaded.");
  }
  return path;
}
