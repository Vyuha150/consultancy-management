/**
 * Seminar Forms API
 * GET /api/field-marketing/forms - List seminar forms
 * POST /api/field-marketing/forms - Create a seminar form
 * PATCH /api/field-marketing/forms?id= - Open or close a seminar form
 */

import { ObjectId } from 'mongodb';
import { getDatabase, serializeDoc } from '../../../lib/mongodb';
import { ADMINS, withAuth } from '../../../lib/auth';
import { isDate } from '../../../lib/validation';

export default withAuth(async (req, res, user) => {
  try {
    const db = await getDatabase();
    const forms = db.collection('seminarForms');

    if (req.method === 'GET') {
      return res.status(200).json(serializeDoc(await forms.find({}).sort({ createdAt: -1 }).toArray()));
    }

    if (req.method === 'POST') {
      const { title, description, eventDate, location, isActive } = req.body;
      if (!title || !isDate(eventDate)) {
        return res.status(400).json({ error: 'Title and a valid event date are required' });
      }
      const form = {
        title,
        description: description || '',
        eventDate,
        location: location || '',
        createdBy: user.name,
        isActive: isActive !== false,
        responses: 0,
        createdAt: new Date()
      };
      const result = await forms.insertOne(form);
      return res.status(201).json(serializeDoc({ _id: result.insertedId, ...form }));
    }

    if (req.method === 'PATCH') {
      if (!req.query.id || typeof req.body?.isActive !== 'boolean') {
        return res.status(400).json({ error: 'Form ID and isActive are required' });
      }
      const { matchedCount } = await forms.updateOne(
        { _id: new ObjectId(req.query.id as string) },
        { $set: { isActive: req.body.isActive } }
      );
      if (matchedCount === 0) return res.status(404).json({ error: 'Form not found' });
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('Seminar forms API error:', error);
    return res.status(500).json({ error: 'Failed to process seminar form' });
  }
}, [...ADMINS, 'FIELD_MARKETING']);
