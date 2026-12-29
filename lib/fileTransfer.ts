/** Browser side of document uploads and downloads, which travel in chunks (see lib/documents.ts). */

export const CHUNK_SIZE = 3 * 1024 * 1024;
export const MAX_FILE_MB = 20;

const failure = async (response: Response, fallback: string) =>
  new Error((await response.json().catch(() => null))?.error || fallback);

/** Upload one file and return the id to save it under. */
export async function uploadFile(file: File): Promise<string> {
  let docId = '';
  for (let n = 0; n * CHUNK_SIZE < file.size; n++) {
    const response = await fetch(`/api/counselor-profile/upload?n=${n}${docId ? `&docId=${docId}` : ''}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file.slice(n * CHUNK_SIZE, (n + 1) * CHUNK_SIZE)
    });
    if (!response.ok) throw await failure(response, `"${file.name}" could not be uploaded`);
    docId = (await response.json()).docId;
  }
  return docId;
}

/** Download one document and save it under its original name. */
export async function downloadFile(doc: { id: string; fileName: string; mimeType?: string; chunks?: number }) {
  const parts: Blob[] = [];
  for (let n = 0; n < (doc.chunks || 1); n++) {
    const response = await fetch(`/api/counselor-profile/doc/${doc.id}?n=${n}`);
    if (!response.ok) throw await failure(response, 'The document could not be downloaded');
    parts.push(await response.blob());
  }
  const url = URL.createObjectURL(new Blob(parts, { type: doc.mimeType || 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = doc.fileName || 'document';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
