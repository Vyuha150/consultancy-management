/** Lead creation shared by the leads and field marketing APIs. */

import type { Db } from 'mongodb';
import { isDate, isEmail, isPhone, LEAD_STAGES } from './validation';

type Result = { lead: any } | { error: string; status: number };

export async function createLead(db: Db, input: any): Promise<Result> {
  const name = String(input?.name ?? '').trim();
  const email = String(input?.email ?? '').trim();
  const phone = String(input?.phone ?? '').trim();
  const pipeline = input?.pipeline || 'NEW';

  if (!name || !email || !phone) return { status: 400, error: 'Name, email, and phone are required' };
  if (!isEmail(email)) return { status: 400, error: 'Email address is not valid' };
  if (!isPhone(phone)) return { status: 400, error: 'Phone number is not valid' };
  if (!LEAD_STAGES.includes(pipeline)) return { status: 400, error: 'Unknown pipeline stage' };

  if (!input.allowDuplicate) {
    const existing = await db.collection('leads').findOne({ $or: [{ phone }, { email }] });
    if (existing) {
      return { status: 409, error: `A lead with this phone or email already exists: ${existing.name}` };
    }
  }

  const lead: any = {
    name,
    email,
    phone,
    source: input.source || 'MANUAL_ENTRY',
    pipeline,
    qualificationScore: 50,
    interestedCountries: input.interestedCountries || [],
    interestedPrograms: input.interestedPrograms || [],
    location: input.location || '',
    interestLevel: input.interestLevel || null,
    referredBy: input.referredBy || '',
    formId: input.formId || null,
    consentStatus: input.consentStatus === true,
    consentDate: input.consentStatus === true ? new Date() : null,
    status: 'ACTIVE',
    createdAt: new Date(),
    updatedAt: new Date(),
    notes: input.notes || '',
    followUpDate: isDate(input.followUpDate)
      ? new Date(input.followUpDate)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    assignedTo: input.assignedTo || null
  };
  const result = await db.collection('leads').insertOne(lead);
  return { lead: { ...lead, _id: result.insertedId } };
}
