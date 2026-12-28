/**
 * Users API
 * GET /api/users - Get all users (excluding password)
 * POST /api/users - Create a new user
 */

import { ADMINS, ROLES, withAuth } from '../../../lib/auth';
import { escapeRegex, isEmail } from '../../../lib/validation';
import bcrypt from 'bcryptjs';
import { getDatabase, serializeDoc } from '../../../lib/mongodb';

export default withAuth(async (req, res, user) => {
  if (req.method === 'GET') {
    try {
      const db = await getDatabase();
      const { role, status } = req.query;
      
      const query: any = {};
      
      if (role) query.role = String(role);
      if (status) query.status = String(status);
      
      const users = await db.collection('users')
        .find(query)
        .project({ password: 0, passwordHash: 0 })
        .toArray();
      
      res.status(200).json(serializeDoc(users));
    } catch (error) {
      console.error('Users API error:', error);
      res.status(500).json({ error: 'Failed to fetch users' });
    }
  } else if (req.method === 'POST') {
    try {
      const db = await getDatabase();
      const { name, password, role, teamId, dataScope, status } = req.body;
      const email = String(req.body.email || '').trim().toLowerCase();

      // Validation
      if (!name || !email || !password) {
        return res.status(400).json({ message: 'Name, email, and password are required' });
      }

      if (!isEmail(email)) {
        return res.status(400).json({ message: 'Email address is not valid' });
      }
      if (typeof password !== 'string' || password.length < 6) {
        return res.status(400).json({ message: 'Password must be at least 6 characters' });
      }
      if (role && !ROLES.includes(role)) {
        return res.status(400).json({ message: 'Unknown role' });
      }
      if (role === 'SUPER_ADMIN' && user.role !== 'SUPER_ADMIN') {
        return res.status(403).json({ message: 'Only a Super Admin can create another Super Admin' });
      }

      // Check if user already exists (any letter case)
      const existingUser = await db.collection('users').findOne({
        email: { $regex: `^${escapeRegex(email)}$`, $options: 'i' }
      });
      if (existingUser) {
        return res.status(400).json({ message: 'User with this email already exists' });
      }

      // Create new user
      const newUser = {
        name,
        email,
        password: await bcrypt.hash(password, 10),
        role: role || 'TELECALLER',
        teamId: teamId || null,
        dataScope: dataScope || 'ONLY_ASSIGNED',
        status: status || 'ACTIVE',
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const result = await db.collection('users').insertOne(newUser);
      
      // Return user without password
      const { password: _, ...userWithoutPassword } = newUser;
      
      res.status(201).json({ 
        success: true, 
        user: serializeDoc({ ...userWithoutPassword, _id: result.insertedId }) 
      });
    } catch (error) {
      console.error('Create user error:', error);
      res.status(500).json({ message: 'Failed to create user' });
    }
  } else {
    return res.status(405).json({ error: 'Method not allowed' });
  }
}, { POST: ADMINS });
