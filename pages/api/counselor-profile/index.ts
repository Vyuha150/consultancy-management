/**
 * Counselor Profile Upload API
 * POST /api/counselor-profile - Upload counselor documents and verified details
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import { IncomingForm, File as FormidableFile } from 'formidable';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { ObjectId } from 'mongodb';
import { getDatabase } from '../../../lib/mongodb';
import { withAuth } from '../../../lib/auth';

export const config = {
  api: {
    bodyParser: false,
  },
};

const ensureUploadDir = (dirPath: string) => {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
};

const toSingleFile = (file: FormidableFile | FormidableFile[] | undefined) => {
  if (!file) return null;
  return Array.isArray(file) ? file[0] : file;
};

const toFileArray = (file: FormidableFile | FormidableFile[] | undefined) => {
  if (!file) return [] as FormidableFile[];
  return Array.isArray(file) ? file : [file];
};

const PROFILE_COLLECTIONS = ['counselorProfiles', 'counsellorProfiles', 'councellorProfiles'];
const DOC_COLLECTIONS = ['counselorDocuments', 'counsellorDocuments', 'councellorDocuments'];

const getPreferredCollection = async (db: any, names: string[]) => {
  for (const name of names) {
    const count = await db.collection(name).countDocuments();
    if (count > 0) return name;
  }
  return names[0];
};

const readJson = async (req: NextApiRequest) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
};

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
            uploadedAt: doc.uploadedAt,
          }))
        };
      }));

      return res.status(200).json({ profiles: payload });
    }

    if (req.method === 'PATCH') {
      try {
        // Body parsing is off for this route because of the file uploads
        const { profileId, status, action, docId } = await readJson(req).catch(() => ({} as any));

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
          const result = await db.collection(docCollection).deleteOne({ _id: new ObjectId(docId), ...filter });
          if (result.deletedCount === 0) {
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

        await db.collection(docCollection).deleteMany(await docsFilter(db, profileCollection, profile));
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

    const uploadDir = path.join(os.tmpdir(), 'counselor-uploads');
    ensureUploadDir(uploadDir);

    const form = new IncomingForm({
      uploadDir,
      keepExtensions: true,
      multiples: true,
    });

    return new Promise((resolve) => {
      form.parse(req, async (err, fields, files) => {
        if (err) {
          return resolve(res.status(400).json({ error: 'Failed to parse upload' }));
        }

        const fullName = String(fields.fullName || '').trim();
        const mobile = String(fields.mobile || '').trim();
        const email = String(fields.email || '').trim();
        const aadhar = String(fields.aadhar || '').trim();
        const counselorId = user.id;
        const editingId = String(fields.profileId || '').trim();

        if (!fullName || !mobile || !email || !aadhar) {
          return resolve(res.status(400).json({ error: 'Missing required personal details' }));
        }

        const requiredFiles = [
          { key: 'marksheet', label: 'Marksheet', docType: 'MARKSHEET' },
          { key: 'certificate', label: 'Certificate', docType: 'CERTIFICATE' },
          { key: 'transcript', label: 'Transcript', docType: 'TRANSCRIPT' },
          { key: 'consolidated', label: 'Consolidated', docType: 'CONSOLIDATED' },
          { key: 'resume', label: 'Resume', docType: 'RESUME' },
          { key: 'sop', label: 'SOP', docType: 'SOP' },
          { key: 'passport', label: 'Passport', docType: 'PASSPORT' },
        ];

        const missing = requiredFiles.filter((file) => !toSingleFile(files[file.key] as any));
        const lorFiles = toFileArray(files.lorFiles as any);

        if (editingId && !isId(editingId)) {
          return resolve(res.status(400).json({ error: 'Invalid profileId' }));
        }
        // An edit may leave documents out to keep the ones already uploaded
        if (!editingId && (missing.length > 0 || lorFiles.length === 0)) {
          return resolve(res.status(400).json({ error: 'Missing required documents or LOR files' }));
        }

        try {
          const db = await getDatabase();
          const profileCollection = await getPreferredCollection(db, PROFILE_COLLECTIONS);
          const docCollection = await getPreferredCollection(db, DOC_COLLECTIONS);

          const details = { fullName, mobile, email, aadhar, updatedAt: new Date() };
          let profileId: ObjectId;

          if (editingId) {
            const existing = await db.collection(profileCollection).findOne({ _id: new ObjectId(editingId), ...ownOnly });
            if (!existing) {
              return resolve(res.status(404).json({ error: 'Profile not found' }));
            }
            profileId = existing._id;
            await db.collection(profileCollection).updateOne({ _id: profileId }, { $set: details });

            // Newly uploaded documents replace the old ones of the same type
            const replaced = requiredFiles.filter(file => toSingleFile(files[file.key] as any)).map(file => file.docType);
            if (lorFiles.length > 0) replaced.push('LOR');
            await db.collection(docCollection).deleteMany({
              docType: { $in: replaced },
              ...(await docsFilter(db, profileCollection, existing))
            });
          } else {
            // Tie older documents to the existing profile before this counselor has two
            const existing = await db.collection(profileCollection).find({ counselorId }).limit(2).toArray();
            if (existing.length === 1) {
              await db.collection(docCollection).updateMany(
                { profileId: null, counselorId },
                { $set: { profileId: existing[0]._id } }
              );
            }

            const created = await db.collection(profileCollection).insertOne({
              counselorId,
              ...details,
              status: 'Pending',
              createdAt: new Date()
            });
            profileId = created.insertedId;
          }

          const storeFile = async (file: FormidableFile, docType: string) => {
            const buffer = fs.readFileSync(file.filepath);
            const docData = {
              profileId,
              counselorId,
              docType,
              fileName: file.originalFilename || 'document',
              mimeType: file.mimetype || 'application/octet-stream',
              size: file.size,
              data: buffer,
              uploadedAt: new Date(),
            };
            await db.collection(docCollection).insertOne(docData);
            fs.unlinkSync(file.filepath);
          };

          for (const file of requiredFiles) {
            const uploadFile = toSingleFile(files[file.key] as any);
            if (uploadFile) {
              await storeFile(uploadFile, file.docType);
            }
          }

          for (const lorFile of lorFiles) {
            await storeFile(lorFile, 'LOR');
          }

          return resolve(res.status(200).json({ success: true, profileId: String(profileId) }));
        } catch (storeError) {
          console.error('Counselor upload error:', storeError);
          return resolve(res.status(500).json({ error: 'Failed to store documents' }));
        }
      });
    });
  } catch (error) {
    console.error('Counselor profile API error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}, ['SUPER_ADMIN', 'COUNSELOR']);
