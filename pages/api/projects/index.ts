/**
 * Projects API
 * GET /api/projects - Get all projects (placeholder if none)
 */

import { withAuth } from '../../../lib/auth';
import { getDatabase, serializeDoc } from '../../../lib/mongodb';

export default withAuth(async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const db = await getDatabase();
    const projects = await db.collection('projects').find({}).sort({ createdAt: -1 }).toArray();
    return res.status(200).json(serializeDoc(projects));
  } catch (error) {
    console.error('Projects API error:', error);
    return res.status(500).json({ error: 'Failed to fetch projects' });
  }
});
