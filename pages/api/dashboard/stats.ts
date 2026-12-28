/**
 * Dashboard Stats API
 * GET /api/dashboard/stats
 */

import { DASHBOARD_ROLES, withAuth } from '../../../lib/auth';
import { effectiveTaskStatus } from '../../../lib/validation';
import { getDatabase, serializeDoc } from '../../../lib/mongodb';

export default withAuth(async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const db = await getDatabase();
    
    // Get today's leads count
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const leadsToday = await db.collection('leads').countDocuments({
      createdAt: { $gte: today }
    });
    
    // Get total leads
    const leadsTotal = await db.collection('leads').countDocuments({});
    
    // Get active tasks
    const statuses = (await db.collection('tasks').find({}).project({ status: 1, dueDate: 1 }).toArray())
      .map(effectiveTaskStatus);
    const activeTasks = statuses.filter(s => s === 'ASSIGNED' || s === 'IN_PROGRESS').length;
    const overdueTasks = statuses.filter(s => s === 'OVERDUE').length;
    
    // Get conversion rate
    const convertedLeads = await db.collection('leads').countDocuments({
      pipeline: 'CONVERTED'
    });
    const conversionRate = leadsTotal > 0 ? (convertedLeads / leadsTotal * 100) : 0;
    
    // Get AI bot response rate
    const activeWhatsapp = await db.collection('whatsapp_conversations').countDocuments({
      status: 'ACTIVE'
    });
    const totalWhatsapp = await db.collection('whatsapp_conversations').countDocuments({});
    const aiResponseRate = totalWhatsapp > 0 ? (activeWhatsapp / totalWhatsapp * 100) : null;
    
    const stats = {
      leadsToday,
      leadsTotal,
      activeTasks,
      overdueTasks,
      conversionRate: Math.round(conversionRate * 10) / 10,
      aiResponseRate: aiResponseRate === null ? null : Math.round(aiResponseRate * 10) / 10
    };
    
    res.status(200).json(stats);
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard stats' });
  }
}, DASHBOARD_ROLES);
