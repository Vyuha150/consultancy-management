/**
 * Counselor Document Download API
 * GET /api/counselor-profile/doc/:id?n= - Download one chunk of a document
 */

import { withAuth } from '../../../../lib/auth';
import { ObjectId } from 'mongodb';
import { CHUNK_COLLECTION, DOC_COLLECTIONS, getPreferredCollection } from '../../../../lib/documents';
import { getDatabase } from '../../../../lib/mongodb';

const toBuffer = (data: any): Buffer =>
  Buffer.isBuffer(data) ? data : Buffer.from(data?.buffer || []);

export default withAuth(async (req, res, user) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { id } = req.query;
    if (!id || Array.isArray(id)) {
      return res.status(400).json({ error: 'Invalid document id' });
    }

    const db = await getDatabase();
    const docCollection = await getPreferredCollection(db, DOC_COLLECTIONS);

    const doc = await db.collection(docCollection).findOne({ _id: new ObjectId(id) });

    if (!doc || (user.role !== 'SUPER_ADMIN' && doc.counselorId !== user.id)) {
      return res.status(404).json({ error: 'Document not found' });
    }

    // Older documents hold their contents in the record itself
    let data = doc.data;
    if (doc.chunks) {
      const chunk = await db.collection(CHUNK_COLLECTION).findOne({ docId: doc._id, n: Number(req.query.n) || 0 });
      if (!chunk) return res.status(404).json({ error: 'Document not found' });
      data = chunk.data;
    }

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment');
    return res.status(200).send(toBuffer(data));
  } catch (error) {
    console.error('Document download error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}, ['SUPER_ADMIN', 'COUNSELOR']);
