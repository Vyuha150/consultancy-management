/**
 * PATCH /api/employees/[id] - Lock or unlock an account, change its task capacity, or reset its password
 */

import bcrypt from 'bcryptjs';
import { ObjectId } from 'mongodb';
import { getDatabase } from '../../../lib/mongodb';
import { ADMINS, withAuth } from '../../../lib/auth';

export default withAuth(async (req, res, user) => {
  if (req.method !== 'PATCH') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { isLocked, maxCapacity, password } = req.body || {};
    const updates: any = {};

    if (isLocked !== undefined) {
      if (typeof isLocked !== 'boolean') return res.status(400).json({ error: 'isLocked must be true or false' });
      if (isLocked && req.query.id === user.id) return res.status(400).json({ error: 'You cannot lock your own account' });
      updates.isLocked = isLocked;
    }
    if (maxCapacity !== undefined) {
      const capacity = Number(maxCapacity);
      if (!Number.isInteger(capacity) || capacity < 1) return res.status(400).json({ error: 'Capacity must be a whole number of at least 1' });
      updates.maxCapacity = capacity;
    }
    if (password !== undefined) {
      if (typeof password !== 'string' || password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
      updates.password = await bcrypt.hash(password, 10);
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'Nothing to update' });
    }

    const db = await getDatabase();
    const filter: any = { _id: new ObjectId(req.query.id as string) };
    if (user.role !== 'SUPER_ADMIN') filter.role = { $ne: 'SUPER_ADMIN' };

    const result = await db.collection('users').updateOne(filter, { $set: { ...updates, updatedAt: new Date() } });
    if (result.matchedCount === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Employee update error:', error);
    return res.status(500).json({ error: 'Failed to update employee' });
  }
}, ADMINS);
