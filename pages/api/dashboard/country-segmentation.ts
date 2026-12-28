/**
 * Country Segmentation API
 * GET /api/dashboard/country-segmentation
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
      { $unwind: '$interestedCountries' },
      {
        $group: {
          _id: '$interestedCountries',
          leads: { $sum: 1 }
        }
      },
      {
        $project: {
          name: '$_id',
          leads: '$leads',
          _id: 0
        }
      },
      { $sort: { leads: -1 } },
      { $limit: 5 }
    ]).toArray();
    
    res.status(200).json(serializeDoc(results));
  } catch (error) {
    console.error('Country segmentation error:', error);
    res.status(500).json({ error: 'Failed to fetch country segmentation' });
  }
}, DASHBOARD_ROLES);
