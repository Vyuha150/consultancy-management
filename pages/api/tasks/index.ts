/**
 * Tasks API
 * GET /api/tasks - Get tasks (staff see their own, admins see all)
 * POST /api/tasks - Create new task
 * PATCH /api/tasks/[id] - Update task
 * DELETE /api/tasks/[id] - Delete task
 */

import { ObjectId } from 'mongodb';
import { getDatabase, serializeDoc } from '../../../lib/mongodb';
import { DASHBOARD_ROLES, isAdmin, withAuth } from '../../../lib/auth';
import { effectiveTaskStatus, isDate, pick, TASK_STATUSES } from '../../../lib/validation';

const EDITABLE = ['title', 'description', 'leadName', 'projectId', 'dueDate', 'type', 'priority', 'assignedTo', 'status', 'notes', 'checklist'];

export default withAuth(async (req, res, user) => {
  try {
    const db = await getDatabase();
    const tasks = db.collection('tasks');

    if (req.method === 'GET') {
      const { assigned_to, status, project_id } = req.query;

      const query: any = {};
      if (assigned_to) query.assignedTo = String(assigned_to);
      if (project_id) query.projectId = String(project_id);
      if (!DASHBOARD_ROLES.includes(user.role)) query.assignedTo = user.id;

      const rows = (await tasks.find(query).sort({ dueDate: 1 }).toArray())
        .map(task => ({ ...task, status: effectiveTaskStatus(task) }))
        .filter(task => !status || task.status === status);

      return res.status(200).json(serializeDoc(rows));
    }

    if (req.method === 'POST') {
      const { title, description, leadName, projectId, dueDate, type, priority, source } = req.body;
      const assignedTo = isAdmin(user) ? req.body.assignedTo : user.id;

      if (!title || !dueDate) {
        return res.status(400).json({ error: 'Title and due date are required' });
      }
      if (!isDate(dueDate)) {
        return res.status(400).json({ error: 'Due date is not a valid date' });
      }

      const newTask = {
        title,
        description,
        leadName,
        projectId,
        dueDate,
        type,
        priority: priority || 'MEDIUM',
        assignedTo: assignedTo || null,
        source,
        status: assignedTo ? 'ASSIGNED' : 'UNASSIGNED',
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const result = await tasks.insertOne(newTask);
      return res.status(201).json(serializeDoc({ _id: result.insertedId, ...newTask }));
    }

    const { id } = req.query;
    if (req.method !== 'PATCH' && req.method !== 'DELETE') {
      return res.status(405).json({ error: 'Method not allowed' });
    }
    if (!id || typeof id !== 'string') {
      return res.status(400).json({ error: 'Task ID is required' });
    }

    const _id = new ObjectId(id);
    const task = await tasks.findOne({ _id });
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    if (req.method === 'DELETE') {
      if (!isAdmin(user)) {
        return res.status(403).json({ error: 'Only an admin can delete tasks' });
      }
      await tasks.deleteOne({ _id });
      return res.status(200).json({ message: 'Task deleted successfully' });
    }

    if (!isAdmin(user) && task.assignedTo !== user.id) {
      return res.status(403).json({ error: 'This task is not assigned to you' });
    }

    const updates: any = pick(req.body, isAdmin(user) ? EDITABLE : ['status', 'notes', 'checklist']);
    if (updates.status && !TASK_STATUSES.includes(updates.status)) {
      return res.status(400).json({ error: 'Unknown task status' });
    }
    if (updates.dueDate !== undefined && !isDate(updates.dueDate)) {
      return res.status(400).json({ error: 'Due date is not a valid date' });
    }
    // Keep the status in step with whether anyone owns the task
    if (updates.assignedTo !== undefined) {
      if (!updates.assignedTo) updates.status = 'UNASSIGNED';
      else if (!updates.status && task.status === 'UNASSIGNED') updates.status = 'ASSIGNED';
    }

    await tasks.updateOne({ _id }, { $set: { ...updates, updatedAt: new Date() } });
    return res.status(200).json({ message: 'Task updated successfully' });
  } catch (error) {
    console.error('Tasks API error:', error);
    return res.status(500).json({ error: 'Failed to process task request' });
  }
});
