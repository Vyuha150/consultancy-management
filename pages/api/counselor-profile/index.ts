/**
 * Counselor Profile API
 * GET /api/counselor-profile - Student profiles with their document lists
 * POST /api/counselor-profile - Create or edit a profile, using documents already sent to /upload
 * PATCH /api/counselor-profile - Verify a profile or delete one document
 * DELETE /api/counselor-profile?profileId= - Delete a profile and its documents
 */

import { ObjectId } from 'mongodb';
import { getDatabase } from '../../../lib/mongodb';
import { withAuth } from '../../../lib/auth';
import { CHUNK_COLLECTION, DOC_COLLECTIONS, getPreferredCollection, removeDocs } from '../../../lib/documents';

const PROFILE_COLLECTIONS = ['counselorProfiles', 'counsellorProfiles', 'councellorProfiles'];
const REQUIRED_DOCS = ['MARKSHEET', 'CERTIFICATE', 'TRANSCRIPT', 'CONSOLIDATED', 'RESUME', 'SOP', 'PASSPORT', 'LOR'];

const isId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{24}$/i.test(value);

/**
 * Documents belonging to a profile. Uploads made before profile ids were saved only
 * carry the counselor's id; those belong to that counselor's profile when they have just one.
 */
const docsFilter = async (db: any, profileCollection: string, profile: any) => {
  const own = [{ profileId: profile._id }, { profileId: String(profile._id) }];
  const siblings = await db.collection(profileCollection).countDocuments({ counselorId: profile.counselorId });
  return siblings > 1
    ? { $or: own }
    : { $or: [...own, { profileId: null, counselorId: profile.counselorId }] };
};

export default withAuth(async (req, res, user) => {
  // Counselors work only on the student profiles they created
  const ownOnly = user.role === 'SUPER_ADMIN' ? {} : { counselorId: user.id };

  try {
    if (req.method === 'GET') {
      const db = await getDatabase();
      const profileCollection = await getPreferredCollection(db, PROFILE_COLLECTIONS);
      const docCollection = await getPreferredCollection(db, DOC_COLLECTIONS);

      const profiles = await db.collection(profileCollection).find(ownOnly).sort({ updatedAt: -1 }).toArray();

      const payload = await Promise.all(profiles.map(async (profile) => {
        const docs = await db.collection(docCollection)
          .find(await docsFilter(db, profileCollection, profile))
          .project({ data: 0 })
          .toArray();
        const uploads = docs.filter(doc => doc.uploadedAt).map(doc => new Date(doc.uploadedAt).getTime());

        return {
          id: String(profile._id),
          counselorId: profile.counselorId,
          fullName: profile.fullName,
          mobile: profile.mobile,
          email: profile.email,
          aadhar: profile.aadhar,
          status: profile.status || 'Pending',
          createdAt: profile.createdAt,
          updatedAt: profile.updatedAt,
          totalDocs: docs.length,
          lorCount: docs.filter(doc => doc.docType === 'LOR').length,
          lastUpload: uploads.length ? new Date(Math.max(...uploads)) : null,
          docs: docs.map(doc => ({
            id: String(doc._id),
            docType: doc.docType,
            fileName: doc.fileName,
            mimeType: doc.mimeType,
            size: doc.size,
            chunks: doc.chunks || 1,
            uploadedAt: doc.uploadedAt,
          }))
        };
      }));

      return res.status(200).json({ profiles: payload });
    }

    if (req.method === 'PATCH') {
      try {
        const { profileId, status, action, docId } = req.body || {};

        if (!isId(profileId)) {
          return res.status(400).json({ error: 'Missing or invalid profileId' });
        }

        const db = await getDatabase();
        const profileCollection = await getPreferredCollection(db, PROFILE_COLLECTIONS);
        const docCollection = await getPreferredCollection(db, DOC_COLLECTIONS);

        const profile = await db.collection(profileCollection).findOne({ _id: new ObjectId(profileId), ...ownOnly });
        if (!profile) {
          return res.status(404).json({ error: 'Profile not found' });
        }

        if (action === 'updateStatus' && status) {
          if (user.role !== 'SUPER_ADMIN') {
            return res.status(403).json({ error: 'Only a Super Admin can verify profiles' });
          }
          await db.collection(profileCollection).updateOne(
            { _id: profile._id },
            { $set: { status, updatedAt: new Date() } }
          );
          return res.status(200).json({ success: true, message: 'Status updated' });
        }

        if (action === 'deleteDoc' && isId(docId)) {
          const filter = await docsFilter(db, profileCollection, profile);
          if (await removeDocs(db, docCollection, { _id: new ObjectId(docId), ...filter }) === 0) {
            return res.status(404).json({ error: 'Document not found' });
          }
          return res.status(200).json({ success: true, message: 'Document deleted' });
        }

        return res.status(400).json({ error: 'Invalid action' });
      } catch (error) {
        console.error('Counselor PATCH error:', error);
        return res.status(500).json({ error: 'Failed to process request' });
      }
    }

    if (req.method === 'DELETE') {
      try {
        let profileId = req.query.profileId;
        if (Array.isArray(profileId)) {
          profileId = profileId[0];
        }
        
        if (!profileId) {
          return res.status(400).json({ error: 'Missing profileId' });
        }

        const db = await getDatabase();
        const profileCollection = await getPreferredCollection(db, PROFILE_COLLECTIONS);
        const docCollection = await getPreferredCollection(db, DOC_COLLECTIONS);

        const profile = await db.collection(profileCollection).findOne({ _id: new ObjectId(profileId), ...ownOnly });
        if (!profile) {
          return res.status(404).json({ error: 'Profile not found' });
        }

        await removeDocs(db, docCollection, await docsFilter(db, profileCollection, profile));
        await db.collection(profileCollection).deleteOne({ _id: profile._id });

        return res.status(200).json({ success: true, message: 'Profile and all documents deleted' });
      } catch (error) {
        console.error('Counselor DELETE error:', error);
        return res.status(500).json({ error: 'Failed to delete profile' });
      }
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const body = req.body || {};
    const [fullName, mobile, email, aadhar] = ['fullName', 'mobile', 'email', 'aadhar'].map(key => String(body[key] || '').trim());
    const files: any[] = Array.isArray(body.files) ? body.files : [];

    if (!fullName || !mobile || !email || !aadhar) {
      return res.status(400).json({ error: 'Missing required personal details' });
    }
    if (files.length > 30 || files.some(file => !isId(file?.docId) || !REQUIRED_DOCS.includes(file.docType))) {
      return res.status(400).json({ error: 'Invalid document list' });
    }
    // An edit may leave documents out to keep the ones already uploaded
    if (!body.profileId && REQUIRED_DOCS.some(docType => !files.some(file => file.docType === docType))) {
      return res.status(400).json({ error: 'Missing required documents or LOR files' });
    }

    const db = await getDatabase();
    const profileCollection = await getPreferredCollection(db, PROFILE_COLLECTIONS);
    const docCollection = await getPreferredCollection(db, DOC_COLLECTIONS);

    const existing = body.profileId
      ? await db.collection(profileCollection).findOne({ _id: new ObjectId(body.profileId as string), ...ownOnly })
      : null;
    if (body.profileId && !existing) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    // Check that every file arrived completely before changing anything
    const documents = [];
    for (const file of files) {
      const docId = new ObjectId(file.docId as string);
      const chunks = await db.collection(CHUNK_COLLECTION)
        .find({ docId, uploadedBy: user.id, pending: true })
        .project({ n: 1, size: 1 })
        .toArray();
      const size = chunks.reduce((sum, chunk) => sum + chunk.size, 0);
      const complete = chunks.length > 0 && chunks.every(chunk => chunk.n < chunks.length) && size === file.size;
      if (!complete) {
        return res.status(400).json({ error: 'A document did not upload completely. Please try again.' });
      }
      documents.push({
        _id: docId,
        counselorId: existing ? existing.counselorId : user.id,
        docType: file.docType,
        fileName: String(file.fileName || 'document').slice(0, 200),
        mimeType: String(file.mimeType || 'application/octet-stream').slice(0, 100),
        size,
        chunks: chunks.length,
        uploadedAt: new Date()
      });
    }

    const details = { fullName, mobile, email, aadhar, updatedAt: new Date() };
    let profileId: ObjectId;
    let replaced: ObjectId[] = [];

    if (existing) {
      profileId = existing._id;
      // Newly uploaded documents replace the old ones of the same type
      const old = await db.collection(docCollection)
        .find({ docType: { $in: documents.map(doc => doc.docType) }, ...(await docsFilter(db, profileCollection, existing)) })
        .project({ _id: 1 })
        .toArray();
      replaced = old.map(doc => doc._id);
      await db.collection(profileCollection).updateOne({ _id: profileId }, { $set: details });
    } else {
      // Tie older documents to the existing profile before this counselor has two
      const own = await db.collection(profileCollection).find({ counselorId: user.id }).limit(2).toArray();
      if (own.length === 1) {
        await db.collection(docCollection).updateMany(
          { profileId: null, counselorId: user.id },
          { $set: { profileId: own[0]._id } }
        );
      }

      const created = await db.collection(profileCollection).insertOne({
        counselorId: user.id,
        ...details,
        status: 'Pending',
        createdAt: new Date()
      });
      profileId = created.insertedId;
    }

    if (documents.length > 0) {
      await db.collection(docCollection).insertMany(documents.map(doc => ({ ...doc, profileId })));
      await db.collection(CHUNK_COLLECTION).updateMany(
        { docId: { $in: documents.map(doc => doc._id) } },
        { $set: { pending: false } }
      );
    }
    if (replaced.length > 0) await removeDocs(db, docCollection, { _id: { $in: replaced } });

    return res.status(200).json({ success: true, profileId: String(profileId) });
  } catch (error) {
    console.error('Counselor profile API error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}, ['SUPER_ADMIN', 'COUNSELOR']);
