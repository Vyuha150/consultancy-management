/**
 * Leads API
 * GET /api/leads - Get all leads with filters
 * POST /api/leads - Create a new lead
 * PATCH /api/leads - Assign one or more leads
 */

import { ObjectId } from 'mongodb';
import { getDatabase, serializeDoc } from '../../../lib/mongodb';
import { ADMINS, isAdmin, withAuth } from '../../../lib/auth';
import { createLead } from '../../../lib/leads';
import { escapeRegex } from '../../../lib/validation';

export default withAuth(async (req, res, user) => {
  try {
    const db = await getDatabase();

    if (req.method === 'GET') {
      const { limit, pipeline, stage, source, status, assignedTo, q } = req.query;

      const query: any = {};
      if (pipeline || stage) query.pipeline = String(pipeline || stage);
      if (source) query.source = String(source);
      if (status) query.status = String(status);
      if (assignedTo) query.assignedTo = String(assignedTo);

      if (q) {
        const match = { $regex: escapeRegex(String(q)), $options: 'i' };
        query.$or = [{ name: match }, { phone: match }, { email: match }];
      }
      // Telecallers see the leads assigned to them; the agent manager sees referrals
      if (user.role === 'TELECALLER') query.assignedTo = user.id;
      if (user.role === 'AGENT_MANAGER') query.source = 'REFERRAL';

      const cursor = db.collection('leads').find(query).sort({ createdAt: -1 });
      const limitNum = parseInt(limit as string, 10);
      if (limitNum > 0) cursor.limit(limitNum);

      return res.status(200).json(serializeDoc(await cursor.toArray()));
    }

    if (req.method === 'POST') {
      const input = { ...req.body };
      if (user.role === 'AGENT_MANAGER') input.source = 'REFERRAL';
      // A telecaller keeps the leads they bring in
      if (user.role === 'TELECALLER') input.assignedTo = user.id;
      const result = await createLead(db, input);
      if ('error' in result) return res.status(result.status).json({ error: result.error });
      return res.status(201).json(serializeDoc({ id: result.lead._id, ...result.lead }));
    }

    if (req.method === 'PATCH') {
      if (!isAdmin(user)) {
        return res.status(403).json({ error: 'Only an admin can assign leads' });
      }
      const { id, ids, assignedTo } = req.body;
      const leadIds = (Array.isArray(ids) ? ids : [id]).filter(Boolean);

      if (!assignedTo || leadIds.length === 0) {
        return res.status(400).json({ error: 'assignedTo and id(s) are required' });
      }
      if (!leadIds.every(leadId => typeof leadId === 'string' && ObjectId.isValid(leadId))) {
        return res.status(400).json({ error: 'Valid lead id(s) required' });
      }

      const owner = ObjectId.isValid(assignedTo) && await db.collection('users').findOne({ _id: new ObjectId(assignedTo) });
      if (!owner) return res.status(400).json({ error: 'That staff member no longer exists' });

      await db.collection('leads').updateMany(
        { _id: { $in: leadIds.map(leadId => new ObjectId(leadId)) } },
        {
          $set: { assignedTo, updatedAt: new Date() },
          $push: { activity: { text: `Assigned to ${owner.name}`, by: user.name, at: new Date() } } as any
        }
      );
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('Leads API error:', error);
    res.status(500).json({ error: 'Failed to process request' });
  }
}, {
  GET: [...ADMINS, 'COUNSELOR', 'SOCIAL_MEDIA', 'AI_OPERATOR', 'TELECALLER', 'AGENT_MANAGER'],
  '*': [...ADMINS, 'COUNSELOR', 'SOCIAL_MEDIA', 'AI_OPERATOR', 'TELECALLER', 'FIELD_MARKETING', 'AGENT_MANAGER']
});
