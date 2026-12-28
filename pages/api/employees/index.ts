/**
 * Employees API
 * GET /api/employees - Get all employees with their stats
 */

import { getDatabase, serializeDoc } from '../../../lib/mongodb';
import { DASHBOARD_ROLES, withAuth } from '../../../lib/auth';
import { effectiveTaskStatus } from '../../../lib/validation';

export default withAuth(async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const db = await getDatabase();

    // Never send password fields to the browser
    const users = await db.collection('users')
      .find({ role: { $ne: 'SUPER_ADMIN' } })
      .project({ password: 0, passwordHash: 0 })
      .toArray();
    const tasks = await db.collection('tasks').find({}).toArray();

    const employees = users.map(user => {
      const statuses = tasks
        .filter(t => t.assignedTo === user._id.toString())
        .map(effectiveTaskStatus);
      const count = (status: string) => statuses.filter(s => s === status).length;
      const completed = count('COMPLETED');

      return {
        ...user,
        stats: {
          completedTasks: completed,
          pendingTasks: count('ASSIGNED'),
          inProgressTasks: count('IN_PROGRESS'),
          overdueTasks: count('OVERDUE'),
          totalTasks: statuses.length,
          completionRate: statuses.length > 0 ? Math.round((completed / statuses.length) * 100) : 0,
          capacity: statuses.length - completed,
          maxCapacity: user.maxCapacity || 10
        }
      };
    });

    res.status(200).json(serializeDoc(employees));
  } catch (error) {
    console.error('Employees API error:', error);
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
}, DASHBOARD_ROLES);
