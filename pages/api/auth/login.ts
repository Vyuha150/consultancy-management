/**
 * Authentication API
 * Handles user login and authentication with bcrypt password verification
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import bcrypt from 'bcryptjs';
import { getDatabase } from '../../../lib/mongodb';
import { isBlocked, startSession } from '../../../lib/auth';
import { escapeRegex } from '../../../lib/validation';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { email, password } = req.body || {};

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const db = await getDatabase();

    // Case-insensitive exact match
    const user = await db.collection('users').findOne({
      email: { $regex: `^${escapeRegex(email.trim())}$`, $options: 'i' }
    });

    const valid = !!user && typeof user.password === 'string' && await bcrypt.compare(password, user.password);
    if (!user || !valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (isBlocked(user)) {
      return res.status(403).json({ error: 'This account is locked. Please contact your administrator.' });
    }

    startSession(res, user._id.toString(), user.password);

    // Return user data (without password)
    res.status(200).json({
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status || 'ACTIVE',
      avatar: user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`,
      dataScope: user.dataScope || 'ALL_LEADS',
      team: user.team
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Could not reach the database. Please try again later.' });
  }
}
