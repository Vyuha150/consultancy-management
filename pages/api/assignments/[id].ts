/**
 * Assignment by ID API
 * PATCH /api/assignments/[id] - Update an assignment
 * DELETE /api/assignments/[id] - Delete an assignment
 */

import { ADMINS, withAuth } from '../../../lib/auth';
import { isDate } from '../../../lib/validation';
import { getDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';

export default withAuth(async (req, res) => {
  try {
    const { id } = req.query;
    
    if (!id || typeof id !== 'string') {
      return res.status(400).json({ error: 'Invalid assignment ID' });
    }

    const db = await getDatabase();
    const assignmentsCollection = db.collection('assignments');

    // PATCH - Update assignment
    if (req.method === 'PATCH') {
      const { status, priority, notes, dueDate, assignedTo, assignedToName } = req.body;

      if (dueDate && !isDate(dueDate)) {
        return res.status(400).json({ error: 'Due date is not a valid date' });
      }

      const updateData: any = {};
      if (status) {
        updateData.status = status;
        updateData.completedAt = status === 'COMPLETED' ? new Date() : null;
      }
      if (priority) updateData.priority = priority;
      if (notes !== undefined) updateData.notes = notes;
      if (dueDate !== undefined) updateData.dueDate = dueDate ? new Date(dueDate) : null;
      if (assignedTo) updateData.assignedTo = assignedTo;
      if (assignedToName) updateData.assignedToName = assignedToName;
      updateData.updatedAt = new Date();

      // The driver returns the document itself (null when nothing matched)
      const assignment = await assignmentsCollection.findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: updateData },
        { returnDocument: 'after' }
      );

      if (!assignment) {
        return res.status(404).json({ error: 'Assignment not found' });
      }

      // A reassigned lead belongs to the new owner
      if (assignedTo && ObjectId.isValid(assignment.leadId)) {
        await db.collection('leads').updateOne(
          { _id: new ObjectId(assignment.leadId) },
          { $set: { assignedTo, updatedAt: new Date() } }
        );
      }

      return res.status(200).json({
        _id: assignment._id.toString(),
        id: assignment._id.toString(),
        leadId: assignment.leadId,
        leadName: assignment.leadName,
        assignedTo: assignment.assignedTo,
        assignedToName: assignment.assignedToName,
        status: assignment.status,
        priority: assignment.priority,
        notes: assignment.notes,
        dueDate: assignment.dueDate,
        createdAt: assignment.createdAt,
        completedAt: assignment.completedAt
      });
    }

    // DELETE - Delete assignment
    if (req.method === 'DELETE') {
      const result = await assignmentsCollection.deleteOne(
        { _id: new ObjectId(id) }
      );

      if (result.deletedCount === 0) {
        return res.status(404).json({ error: 'Assignment not found' });
      }

      return res.status(200).json({ message: 'Assignment deleted successfully' });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}, ADMINS);
