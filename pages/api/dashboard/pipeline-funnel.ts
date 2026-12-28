/**
 * Pipeline Funnel API
 * GET /api/dashboard/pipeline-funnel
 */

import { DASHBOARD_ROLES, withAuth } from '../../../lib/auth';
import { getDatabase, serializeDoc } from '../../../lib/mongodb';

export default withAuth(async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const db = await getDatabase();
    
    const results = await db.collection('leads').aggregate([
      {
        $group: {
          _id: { $ifNull: ['$pipeline', { $ifNull: ['$stage', 'NEW'] }] },
          count: { $sum: 1 }
        }
      },
      {
        $project: {
          stage: '$_id',
          count: '$count',
          _id: 0
        }
      }
    ]).toArray();
    
    res.status(200).json(serializeDoc(results));
  } catch (error) {
    console.error('Pipeline funnel error:', error);
    res.status(500).json({ error: 'Failed to fetch pipeline funnel' });
  }
}, DASHBOARD_ROLES);
