import React, { useEffect, useState } from 'react';
import { Bell, Search } from 'lucide-react';
import { User } from '../types';

interface HeaderToolsProps {
  currentUser: User;
  activeTab: string;
  canSearchLeads: boolean;
  onLeadClick: (lead: any) => void;
  onOpenTasks: () => void;
}

const fetchList = (url: string): Promise<any[]> =>
  fetch(url).then(res => (res.ok ? res.json() : [])).then(data => (Array.isArray(data) ? data : [])).catch(() => []);

const PANEL = 'absolute top-full mt-2 w-80 max-w-[85vw] max-h-96 overflow-y-auto bg-white rounded-xl shadow-xl border border-slate-200 z-50 py-2';
const ROW = 'w-full text-left px-4 py-2 hover:bg-slate-50';

/** Search box: finds leads (for roles that can see them) and tasks. */
export const GlobalSearch: React.FC<HeaderToolsProps> = ({ canSearchLeads, onLeadClick, onOpenTasks }) => {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<{ leads: any[]; tasks: any[] } | null>(null);

  useEffect(() => {
    const query = term.trim();
    if (query.length < 2) {
      setResults(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const [leads, tasks] = await Promise.all([
        canSearchLeads ? fetchList(`/api/leads?limit=8&q=${encodeURIComponent(query)}`) : [],
        fetchList('/api/tasks')
      ]);
      const matches = tasks.filter(t => `${t.title} ${t.leadName || ''}`.toLowerCase().includes(query.toLowerCase()));
      if (!cancelled) setResults({ leads, tasks: matches.slice(0, 5) });
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [term, canSearchLeads]);

  const choose = (action: () => void) => { setTerm(''); action(); };

  return (
    <div className="relative hidden md:block">
      <div className="flex items-center bg-slate-100 px-3 py-1.5 rounded-lg w-64 focus-within:ring-2 focus-within:ring-indigo-500 transition-all">
        <Search size={18} className="text-slate-400" />
        <input
          type="text"
          placeholder={canSearchLeads ? 'Search leads, tasks...' : 'Search tasks...'}
          className="bg-transparent border-none outline-none text-sm ml-2 w-full"
          value={term}
          onChange={e => setTerm(e.target.value)}
        />
      </div>
      {results && (
        <div className={`${PANEL} left-0`}>
          {results.leads.map(lead => (
            <button key={lead._id} className={ROW} onClick={() => choose(() => onLeadClick(lead))}>
              <div className="text-sm font-bold text-slate-900">{lead.name}</div>
              <div className="text-xs text-slate-500">Lead • {lead.phone} • {lead.pipeline}</div>
            </button>
          ))}
          {results.tasks.map(task => (
            <button key={task._id} className={ROW} onClick={() => choose(onOpenTasks)}>
              <div className="text-sm font-bold text-slate-900">{task.title}</div>
              <div className="text-xs text-slate-500">Task{task.leadName ? ` • ${task.leadName}` : ''}</div>
            </button>
          ))}
          {results.leads.length + results.tasks.length === 0 && (
            <div className="px-4 py-3 text-sm text-slate-500">Nothing found</div>
          )}
        </div>
      )}
    </div>
  );
};

/** Bell: the signed-in person's open tasks that are due today or overdue. */
export const Notifications: React.FC<HeaderToolsProps> = ({ currentUser, activeTab, onOpenTasks }) => {
  const [open, setOpen] = useState(false);
  const [due, setDue] = useState<any[]>([]);

  useEffect(() => {
    fetchList('/api/tasks').then(tasks => {
      const endOfToday = new Date();
      endOfToday.setHours(23, 59, 59, 999);
      setDue(tasks.filter(t => t.assignedTo === currentUser.id && t.status !== 'COMPLETED' && new Date(t.dueDate) <= endOfToday));
    });
  }, [currentUser.id, activeTab, open]);

  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} title="Notifications" className="relative p-2 text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
        <Bell size={20} />
        {due.length > 0 && <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full border-2 border-white"></span>}
      </button>
      {open && (
        <div className={`${PANEL} right-0`}>
          {due.map(task => (
            <button key={task._id} className={ROW} onClick={() => { setOpen(false); onOpenTasks(); }}>
              <div className="text-sm font-bold text-slate-900">{task.title}</div>
              <div className={`text-xs font-semibold ${task.status === 'OVERDUE' ? 'text-rose-600' : 'text-amber-600'}`}>
                {task.status === 'OVERDUE' ? `Overdue since ${new Date(task.dueDate).toLocaleDateString()}` : 'Due today'}
              </div>
            </button>
          ))}
          {due.length === 0 && <div className="px-4 py-3 text-sm text-slate-500">No tasks due today</div>}
        </div>
      )}
    </div>
  );
};
