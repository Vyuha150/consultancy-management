/**
 * Student documents. Each file is stored as a document record plus its contents in chunks,
 * because the host (Vercel) limits a single request or response to about 4.5 MB.
 */

import type { Db } from 'mongodb';

export const DOC_COLLECTIONS = ['counselorDocuments', 'counsellorDocuments', 'councellorDocuments'];
export const CHUNK_COLLECTION = 'counselorDocumentChunks';

export const getPreferredCollection = async (db: Db, names: string[]) => {
  for (const name of names) {
    const count = await db.collection(name).countDocuments();
    if (count > 0) return name;
  }
  return names[0];
};

/** Delete the matching documents together with their contents; returns how many were deleted. */
export async function removeDocs(db: Db, docCollection: string, filter: any) {
  const docs = await db.collection(docCollection).find(filter).project({ _id: 1 }).toArray();
  if (docs.length === 0) return 0;
  const ids = docs.map(doc => doc._id);
  await db.collection(docCollection).deleteMany({ _id: { $in: ids } });
  await db.collection(CHUNK_COLLECTION).deleteMany({ docId: { $in: ids } });
  return ids.length;
}
