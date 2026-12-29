/**
 * User Profile API
 * Fetches current user profile data
 */

import { isAdmin, withAuth } from '../../../lib/auth';
import { getDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';

// Helper to map role to department
function getDepartmentByRole(role: string, team?: string): string {
  if (team) return team;
  
  const roleMap: Record<string, string> = {
    'SUPER_ADMIN': 'Administration',
    'ADMIN': 'Administration',
    'TELECALLER': 'Telecalling',
    'COUNSELOR': 'Counseling',
    'SOCIAL_MEDIA': 'Marketing',
    'FIELD_MARKETING': 'Marketing',
    'AGENT_MANAGER': 'Operations',
    'AI_OPERATOR': 'AI & Automation'
  };
  
  return roleMap[role] || 'Sales';
}

export default withAuth(async (req, res, sessionUser) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { userId } = req.query;

    if (!userId || typeof userId !== 'string') {
      return res.status(400).json({ error: 'User ID is required' });
    }

    const db = await getDatabase();
    const usersCollection = db.collection('users');

    if (userId !== sessionUser.id && !isAdmin(sessionUser)) {
      return res.status(403).json({ error: 'You can only view your own profile' });
    }

    const user = await usersCollection.findOne({
      _id: new ObjectId(userId)
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get department from role if not set
    const department = user.department || user.team || getDepartmentByRole(user.role, user.team);
    
    // Figures come from the leads assigned to this person
    const leads = db.collection('leads');
    const leadsHandled = await leads.countDocuments({ assignedTo: userId });
    const conversions = await leads.countDocuments({ assignedTo: userId, pipeline: 'CONVERTED' });

    // Return safe user data
    res.status(200).json({
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status || 'ACTIVE',
      avatar: user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`,
      phone: user.phone || '',
      department: department,
      joinDate: user.createdAt ? user.createdAt.toISOString() : new Date().toISOString(),
      lastLogin: user.lastLogin ? user.lastLogin.toISOString() : new Date().toISOString(),
      performanceMetrics: {
        leadsHandled,
        conversions,
        successRate: leadsHandled > 0 ? (conversions / leadsHandled) * 100 : 0
      }
    });
  } catch (error) {
    console.error('Error fetching user profile:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});
