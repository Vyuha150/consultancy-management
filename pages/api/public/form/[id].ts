/**
 * Public enquiry forms (no login): the general enquiry form, id "enquiry", and seminar forms
 * GET /api/public/form/[id] - Form heading
 * POST /api/public/form/[id] - Submit the form, which creates a lead
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import { ObjectId } from 'mongodb';
import { createLead } from '../../../../lib/leads';
import { getDatabase } from '../../../../lib/mongodb';
import { isEmail, isPhone } from '../../../../lib/validation';

const MAX_PER_MINUTE = 30;
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const id = String(req.query.id);
    const db = await getDatabase();
    const seminar = id === 'enquiry' ? null
      : /^[0-9a-f]{24}$/i.test(id) ? await db.collection('seminarForms').findOne({ _id: new ObjectId(id) }) : undefined;

    if (seminar === undefined || (id !== 'enquiry' && (!seminar || !seminar.isActive))) {
      return res.status(404).json({ error: 'This form is closed or does not exist' });
    }

    if (req.method === 'GET') {
      return res.status(200).json(seminar
        ? { title: seminar.title, description: seminar.description, eventDate: seminar.eventDate, location: seminar.location }
        : { title: 'Study Abroad Enquiry', description: 'Share your details and a counselor will contact you.' });
    }
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const body = req.body || {};
    // Hidden from people; only bots fill it in
    if (body.website) return res.status(201).json({ success: true });

    const name = text(body.name, 100);
    const phone = text(body.phone, 20);
    const email = text(body.email, 150);
    if (!name || !isPhone(phone)) return res.status(400).json({ error: 'Please enter your name and a valid phone number' });
    if (email && !isEmail(email)) return res.status(400).json({ error: 'Please enter a valid email address' });
    if (body.consent !== true) return res.status(400).json({ error: 'Please agree to be contacted' });

    const recent = await db.collection('leads').countDocuments({ formId: id, createdAt: { $gte: new Date(Date.now() - 60000) } });
    if (recent >= MAX_PER_MINUTE) return res.status(429).json({ error: 'Too many responses right now. Please try again in a minute.' });

    const country = text(body.country, 60);
    const program = text(body.program, 100);
    const source = seminar ? 'FIELD_MARKETING' : 'SOCIAL_MEDIA';
    const result = await createLead(db, {
      name, phone, source,
      email: email || `${phone.replace(/\D/g, '')}@noemail.local`,
      interestedCountries: country ? [country] : [],
      interestedPrograms: program ? [program] : [],
      notes: `Submitted through: ${seminar ? seminar.title : 'Enquiry form'}`,
      location: seminar?.location,
      formId: id,
      consentStatus: true
    });

    // An existing student gets the same answer, so the form does not reveal who is in the CRM
    if ('error' in result) {
      if (result.status === 409) return res.status(201).json({ success: true });
      return res.status(result.status).json({ error: result.error });
    }

    if (seminar) {
      await db.collection('fieldMarketingLeads').insertOne({
        name, phone,
        location: seminar.location || '',
        eventTag: seminar.title,
        interest: 'WARM',
        followUpDate: result.lead.followUpDate,
        notes: program || country ? [program, country].filter(Boolean).join(', ') : '',
        status: 'NEW',
        assignedTo: null,
        createdAt: new Date(),
        updatedAt: new Date()
      });
      await db.collection('seminarForms').updateOne({ _id: seminar._id }, { $inc: { responses: 1 } });
    }
    return res.status(201).json({ success: true });
  } catch (error) {
    console.error('Public form error:', error);
    return res.status(500).json({ error: 'Something went wrong. Please try again later.' });
  }
}
