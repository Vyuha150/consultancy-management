/**
 * POST /api/counselor-profile/upload?n=&docId= - Store one chunk of a document
 * The first chunk (n=0) is sent without docId and returns the id for the others. The document
 * joins a profile when POST /api/counselor-profile lists its id.
 */

import { ObjectId } from 'mongodb';
import { withAuth } from '../../../lib/auth';
import { CHUNK_COLLECTION } from '../../../lib/documents';
import { CHUNK_SIZE, MAX_FILE_MB } from '../../../lib/fileTransfer';
import { getDatabase } from '../../../lib/mongodb';

export const config = { api: { bodyParser: false } };

const MAX_CHUNKS = Math.ceil((MAX_FILE_MB * 1024 * 1024) / CHUNK_SIZE);

export default withAuth(async (req, res, user) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const n = Number(req.query.n);
    if (!Number.isInteger(n) || n < 0 || (n > 0) !== Boolean(req.query.docId)) {
      return res.status(400).json({ error: 'Invalid upload' });
    }
    if (n >= MAX_CHUNKS) {
      return res.status(413).json({ error: `Each file can be up to ${MAX_FILE_MB} MB` });
    }

    const parts: Buffer[] = [];
    let size = 0;
    for await (const part of req) {
      size += (part as Buffer).length;
      if (size > CHUNK_SIZE) return res.status(413).json({ error: 'This part of the file is too large' });
      parts.push(part as Buffer);
    }
    if (size === 0) return res.status(400).json({ error: 'The file is empty' });

    const chunks = (await getDatabase()).collection(CHUNK_COLLECTION);
    let docId = new ObjectId();
    if (n === 0) {
      // Clear out uploads this person started but never finished
      await chunks.deleteMany({ uploadedBy: user.id, pending: true, createdAt: { $lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } });
    } else {
      docId = new ObjectId(req.query.docId as string);
      if (!await chunks.findOne({ docId, n: n - 1, uploadedBy: user.id, pending: true }, { projection: { _id: 1 } })) {
        return res.status(400).json({ error: 'Invalid upload' });
      }
    }

    await chunks.insertOne({ docId, n, size, data: Buffer.concat(parts), uploadedBy: user.id, pending: true, createdAt: new Date() });
    return res.status(201).json({ docId: docId.toString() });
  } catch (error) {
    console.error('Document upload error:', error);
    return res.status(500).json({ error: 'Failed to store the document' });
  }
}, ['SUPER_ADMIN', 'COUNSELOR']);
