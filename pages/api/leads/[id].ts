/**
 * Single Lead API
 * GET /api/leads/[id] - Get a single lead
 * PATCH /api/leads/[id] - Update a single lead
 * DELETE /api/leads/[id] - Delete a lead and its assignments
 */

import { ObjectId } from 'mongodb';
import { getDatabase, serializeDoc } from '../../../lib/mongodb';
import { ADMINS, isAdmin, withAuth } from '../../../lib/auth';
import { isDate, isEmail, isPhone, LEAD_STAGES, pick } from '../../../lib/validation';

const EDITABLE = [
  'name', 'email', 'phone', 'source', 'pipeline', 'status', 'notes', 'followUpDate', 'assignedTo',
  'interestedCountries', 'interestedPrograms', 'qualificationScore', 'interestLevel', 'location'
];
// What staff may change on a lead that is assigned to them
const OWNER_EDITABLE = ['pipeline', 'notes', 'followUpDate', 'interestLevel'];

export default withAuth(async (req, res, user) => {
  const id = req.query.id as string;

  try {
    const db = await getDatabase();
    const _id = new ObjectId(id);

    const lead = await db.collection('leads').findOne({ _id });
    if (!lead) {
      return res.status(404).json({ error: 'Lead not found' });
    }
    const isOwner = lead.assignedTo === user.id;

    if (req.method === 'GET') {
      if ((user.role === 'TELECALLER' && !isOwner) || (user.role === 'AGENT_MANAGER' && lead.source !== 'REFERRAL')) {
        return res.status(403).json({ error: 'This lead is not assigned to you' });
      }
      return res.status(200).json(serializeDoc(lead));
    }

    if (req.method === 'PATCH') {
      if (!isAdmin(user) && !isOwner) {
        return res.status(403).json({ error: 'This lead is not assigned to you' });
      }
      const updates: any = pick(req.body, isAdmin(user) ? EDITABLE : OWNER_EDITABLE);
      if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'Nothing to update' });
      if (updates.pipeline !== undefined && !LEAD_STAGES.includes(updates.pipeline)) {
        return res.status(400).json({ error: 'Unknown pipeline stage' });
      }
      if (updates.email !== undefined && !isEmail(updates.email)) return res.status(400).json({ error: 'Email address is not valid' });
      if (updates.phone !== undefined && !isPhone(updates.phone)) return res.status(400).json({ error: 'Phone number is not valid' });

      if (updates.followUpDate) {
        if (!isDate(updates.followUpDate)) return res.status(400).json({ error: 'Follow-up date is not a valid date' });
        updates.followUpDate = new Date(updates.followUpDate);
      }

      const changes: string[] = [];
      if (updates.pipeline && updates.pipeline !== lead.pipeline) changes.push(`Stage changed from ${lead.pipeline || 'NEW'} to ${updates.pipeline}`);
      if (updates.followUpDate) changes.push(`Follow-up set for ${updates.followUpDate.toISOString().slice(0, 10)}`);
      if (updates.notes !== undefined && updates.notes !== lead.notes) changes.push('Notes updated');
      if (updates.assignedTo && updates.assignedTo !== lead.assignedTo) {
        const owner = ObjectId.isValid(updates.assignedTo) && await db.collection('users').findOne({ _id: new ObjectId(updates.assignedTo) });
        if (!owner) return res.status(400).json({ error: 'That staff member no longer exists' });
        changes.push(`Assigned to ${owner.name}`);
      }
      const activity = [
        ...(Array.isArray(lead.activity) ? lead.activity : []),
        ...changes.map(text => ({ text, by: user.name, at: new Date() }))
      ];
      await db.collection('leads').updateOne({ _id }, { $set: { ...updates, activity, updatedAt: new Date() } });
      return res.status(200).json({ success: true });
    }

    if (req.method === 'DELETE') {
      await db.collection('leads').deleteOne({ _id });
      await db.collection('assignments').deleteMany({ leadId: id });
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('Lead API error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}, {
  DELETE: ADMINS,
  '*': [...ADMINS, 'COUNSELOR', 'SOCIAL_MEDIA', 'AI_OPERATOR', 'TELECALLER', 'AGENT_MANAGER']
});
