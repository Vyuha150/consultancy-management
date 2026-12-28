/**
 * Single Lead API
 * GET /api/leads/[id] - Get a single lead
 * PATCH /api/leads/[id] - Update a single lead
 * DELETE /api/leads/[id] - Delete a lead and its assignments
 */

import { ObjectId } from 'mongodb';
import { getDatabase, serializeDoc } from '../../../lib/mongodb';
import { ADMINS, withAuth } from '../../../lib/auth';
import { isEmail, isPhone, LEAD_STAGES, pick } from '../../../lib/validation';

const EDITABLE = [
  'name', 'email', 'phone', 'source', 'pipeline', 'status', 'notes', 'followUpDate', 'assignedTo',
  'interestedCountries', 'interestedPrograms', 'qualificationScore', 'interestLevel', 'location'
];

export default withAuth(async (req, res) => {
  const id = req.query.id as string;

  try {
    const db = await getDatabase();
    const _id = new ObjectId(id);

    if (req.method === 'GET') {
      const lead = await db.collection('leads').findOne({ _id });
      if (!lead) {
        return res.status(404).json({ error: 'Lead not found' });
      }
      return res.status(200).json(serializeDoc(lead));
    }

    if (req.method === 'PATCH') {
      const updates: any = pick(req.body, EDITABLE);
      if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'Nothing to update' });
      if (updates.pipeline !== undefined && !LEAD_STAGES.includes(updates.pipeline)) {
        return res.status(400).json({ error: 'Unknown pipeline stage' });
      }
      if (updates.email !== undefined && !isEmail(updates.email)) return res.status(400).json({ error: 'Email address is not valid' });
      if (updates.phone !== undefined && !isPhone(updates.phone)) return res.status(400).json({ error: 'Phone number is not valid' });

      const result = await db.collection('leads').updateOne({ _id }, { $set: { ...updates, updatedAt: new Date() } });
      if (result.matchedCount === 0) {
        return res.status(404).json({ error: 'Lead not found' });
      }
      return res.status(200).json({ success: true });
    }

    if (req.method === 'DELETE') {
      const result = await db.collection('leads').deleteOne({ _id });
      if (result.deletedCount === 0) {
        return res.status(404).json({ error: 'Lead not found' });
      }
      await db.collection('assignments').deleteMany({ leadId: id });
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('Lead API error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}, { GET: [...ADMINS, 'COUNSELOR', 'SOCIAL_MEDIA', 'AI_OPERATOR'], '*': ADMINS });
