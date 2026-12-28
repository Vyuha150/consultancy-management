/** Shared input checks for API routes. */

export const LEAD_STAGES = ['NEW', 'CONTACTED', 'QUALIFIED', 'COUNSELING', 'APPLIED', 'OFFER', 'CONVERTED', 'LOST'];
export const TASK_STATUSES = ['ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'UNASSIGNED'];

export const isEmail = (v: unknown) => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export const isPhone = (v: unknown) => {
  if (typeof v !== 'string' || !/^\+?[\d\s().-]+$/.test(v.trim())) return false;
  const digits = v.replace(/\D/g, '').length;
  return digits >= 7 && digits <= 15;
};

export const isDate = (v: unknown) => !!v && !Number.isNaN(new Date(v as string).getTime());

export const escapeRegex = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Keep only the listed fields of an update, so callers cannot write arbitrary ones. */
export const pick = (source: any, fields: string[]) =>
  Object.fromEntries(fields.filter(f => source?.[f] !== undefined).map(f => [f, source[f]]));

/** An open task whose due day has passed is overdue, whatever status is stored. */
export const effectiveTaskStatus = (task: any) => {
  if (task.status === 'COMPLETED' || !isDate(task.dueDate)) return task.status;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  return new Date(task.dueDate) < startOfToday ? 'OVERDUE' : task.status;
};
