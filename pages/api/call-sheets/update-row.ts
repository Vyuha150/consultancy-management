/**
 * Call Sheet Row Update API
 * PATCH /api/call-sheets/update-row - Update a specific row in a call sheet
 */

import { ADMINS, isAdmin, withAuth } from '../../../lib/auth';
import { getDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';

export default withAuth(async (req, res, user) => {
  if (req.method !== 'PATCH') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const db = await getDatabase();
    const { sheetId, rowId, updates } = req.body;

    if (!sheetId || !rowId) {
      return res.status(400).json({ error: 'Sheet ID and Row ID are required' });
    }

    if (!updates || typeof updates !== 'object') {
      return res.status(400).json({ error: 'Updates are required' });
    }

    const sheetFilter: any = { _id: new ObjectId(sheetId) };
    if (!isAdmin(user)) sheetFilter.assignedTo = user.id;

    // Build the update object for the specific row
    const updateFields: any = {
      updatedAt: new Date(),
      'rows.$.updatedAt': new Date(),
      'rows.$.lastEditedBy': user.id
    };

    if (updates.callStatus !== undefined) updateFields['rows.$.callStatus'] = updates.callStatus;
    if (updates.interestLevel !== undefined) updateFields['rows.$.interestLevel'] = updates.interestLevel;
    if (updates.remarks !== undefined) updateFields['rows.$.remarks'] = updates.remarks;
    if (updates.nextFollowUp !== undefined) updateFields['rows.$.nextFollowUp'] = updates.nextFollowUp;
    if (updates.isPotential !== undefined) updateFields['rows.$.isPotential'] = updates.isPotential;

    if (updates.isConverted !== undefined) updateFields['rows.$.isConverted'] = updates.isConverted;

    // Update the specific row in the rows array
    const result = await db.collection('callSheets').updateOne(
      { 
        ...sheetFilter,
        'rows.id': new ObjectId(rowId)
      },
      { 
        $set: updateFields
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ error: 'Sheet or row not found' });
    }

    // Recount instead of incrementing, so saving a row twice is not counted twice
    if (updates.callStatus !== undefined) {
      const sheet = await db.collection('callSheets').findOne(sheetFilter);
      const completedRows = (sheet?.rows || []).filter(
        (row: any) => row.callStatus && row.callStatus !== 'NOT_CALLED'
      ).length;
      await db.collection('callSheets').updateOne(sheetFilter, { $set: { completedRows } });
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Update row API error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}, [...ADMINS, 'TELECALLER']);
