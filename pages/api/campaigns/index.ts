/**
 * Campaigns API
 * GET /api/campaigns - Get campaigns with optional filters (platform, status)
 * POST /api/campaigns - Create a campaign
 * PATCH /api/campaigns?id= - Update a campaign
 */

import { ObjectId } from 'mongodb';
import { ADMINS, withAuth } from '../../../lib/auth';
import { getDatabase, serializeDoc } from '../../../lib/mongodb';

const PLATFORMS = ['FACEBOOK', 'INSTAGRAM', 'GOOGLE', 'YOUTUBE', 'WHATSAPP', 'LINKEDIN', 'EMAIL'];
const STATUSES = ['ACTIVE', 'PAUSED', 'COMPLETED'];
const NUMBERS = ['budget', 'leads', 'conversions', 'roi'];

function readCampaign(body: any): { campaign: any } | { error: string } {
  const name = String(body?.name ?? '').trim();
  if (!name) return { error: 'Campaign name is required' };
  if (!PLATFORMS.includes(body.platform)) return { error: 'Choose a platform' };
  if (!STATUSES.includes(body.status)) return { error: 'Choose a status' };

  const campaign: any = { name, platform: body.platform, status: body.status };
  for (const field of NUMBERS) {
    const value = Number(body[field] || 0);
    if (!Number.isFinite(value) || (value < 0 && field !== 'roi')) return { error: `${field} must be a number` };
    campaign[field] = value;
  }
  return { campaign };
}

export default withAuth(async (req, res, user) => {
  try {
    const campaigns = (await getDatabase()).collection('campaigns');

    if (req.method === 'GET') {
      const query: Record<string, any> = {};
      if (req.query.platform) query.platform = String(req.query.platform);
      if (req.query.status) query.status = String(req.query.status);

      const rows = await campaigns.find(query).sort({ createdAt: -1 }).toArray();
      // Older records store the totals as leadsCount and convertedCount
      return res.status(200).json(serializeDoc(rows.map(row => ({
        ...row,
        leads: Number(row.leads ?? row.leadsCount) || 0,
        conversions: Number(row.conversions ?? row.convertedCount) || 0
      }))));
    }

    if (req.method === 'POST' || req.method === 'PATCH') {
      const result = readCampaign(req.body);
      if ('error' in result) return res.status(400).json({ error: result.error });

      if (req.method === 'POST') {
        const campaign = { ...result.campaign, createdBy: user.name, createdAt: new Date(), updatedAt: new Date() };
        const { insertedId } = await campaigns.insertOne(campaign);
        return res.status(201).json(serializeDoc({ ...campaign, _id: insertedId }));
      }

      if (!req.query.id) return res.status(400).json({ error: 'Campaign ID is required' });
      const { matchedCount } = await campaigns.updateOne(
        { _id: new ObjectId(req.query.id as string) },
        { $set: { ...result.campaign, updatedAt: new Date() } }
      );
      if (matchedCount === 0) return res.status(404).json({ error: 'Campaign not found' });
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('Campaigns API error:', error);
    return res.status(500).json({ error: 'Failed to process the campaign request' });
  }
}, [...ADMINS, 'SOCIAL_MEDIA']);
