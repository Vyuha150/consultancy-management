/**
 * POST /api/user/password - Change your own password
 */

import bcrypt from 'bcryptjs';
import { ObjectId } from 'mongodb';
import { startSession, withAuth } from '../../../lib/auth';
import { getDatabase } from '../../../lib/mongodb';

export default withAuth(async (req, res, user) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ error: 'The new password must be at least 6 characters' });
    }

    const users = (await getDatabase()).collection('users');
    const _id = new ObjectId(user.id);
    const account = await users.findOne({ _id });
    if (!account || !(await bcrypt.compare(currentPassword, account.password))) {
      return res.status(400).json({ error: 'The current password is not correct' });
    }

    const password = await bcrypt.hash(newPassword, 10);
    await users.updateOne({ _id }, { $set: { password, updatedAt: new Date() } });
    startSession(res, user.id, password);
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Password change error:', error);
    return res.status(500).json({ error: 'Failed to change the password' });
  }
});
