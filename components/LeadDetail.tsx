import React, { useState, useEffect } from 'react';
import {
  X,
  Activity,
  Globe,
  GraduationCap,
  Calendar,
  User as UserIcon,
  ShieldCheck,
  ShieldAlert,
  History,
  CheckCircle,
  XCircle,
  FileText
} from 'lucide-react';
import { LeadStage, User, UserRole } from '../types';

interface LeadDetailProps {
  lead: any;
  currentUser: User;
  onClose: () => void;
  onChanged: () => void;
}

const CARD = 'bg-white p-4 rounded-2xl border border-slate-100 shadow-sm';
const HEADING = 'text-xs font-black text-slate-400 uppercase tracking-widest';
const INPUT = 'w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

const splitList = (value: string) => value.split(',').map(v => v.trim()).filter(Boolean);
const editFieldsOf = (lead: any) => ({
  name: lead.name || '',
  phone: lead.phone || '',
  email: lead.email || '',
  countries: (lead.countryPreference || []).join(', '),
  programs: (lead.interestedPrograms || []).join(', ')
});

const LeadDetail: React.FC<LeadDetailProps> = ({ lead: initialLead, currentUser, onClose, onChanged }) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'preferences' | 'timeline'>('profile');
  const [lead, setLead] = useState<any>(initialLead);
  const [users, setUsers] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [fields, setFields] = useState(editFieldsOf(initialLead));
  const [notes, setNotes] = useState(typeof initialLead.notes === 'string' ? initialLead.notes : '');

  const isAdmin = currentUser.role === UserRole.ADMIN || currentUser.role === UserRole.SUPER_ADMIN;
  const canUpdate = isAdmin || lead.assignedTo === currentUser.id;
  const assignee = users.find(u => u._id === lead.assignedTo);
  const assigneeName = !lead.assignedTo ? 'Unassigned' : assignee?.name || (users.length ? 'Unknown' : 'Loading...');

  useEffect(() => {
    fetch('/api/users')
      .then(res => (res.ok ? res.json() : []))
      .then(data => setUsers(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  const save = async (updates: Record<string, any>) => {
    setSaving(true);
    try {
      const response = await fetch(`/api/leads/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        alert(data?.error || 'Failed to update the lead');
        return false;
      }
      // Read it back so the history and dates are the saved ones
      const fresh = await fetch(`/api/leads/${lead.id}`).then(res => (res.ok ? res.json() : null));
      if (fresh) {
        setLead({
          ...fresh,
          id: lead.id,
          stage: fresh.pipeline || 'NEW',
          countryPreference: fresh.interestedCountries || [],
          program: fresh.interestedPrograms?.join(', ') || 'Not specified'
        });
      }
      onChanged();
      return true;
    } catch (error) {
      alert('Failed to update the lead');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveDetails = async () => {
    const saved = await save({
      name: fields.name.trim(),
      phone: fields.phone.trim(),
      email: fields.email.trim(),
      interestedCountries: splitList(fields.countries),
      interestedPrograms: splitList(fields.programs)
    });
    if (saved) setEditing(false);
  };

  const getStageColor = (stage: string) => {
    switch (stage) {
      case LeadStage.NEW: return 'bg-sky-100 text-sky-700';
      case LeadStage.QUALIFIED: return 'bg-indigo-100 text-indigo-700';
      case LeadStage.CONVERTED: return 'bg-emerald-100 text-emerald-700';
      case LeadStage.LOST: return 'bg-rose-100 text-rose-700';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  const history = [
    ...(Array.isArray(lead.activity) ? lead.activity : []),
    { text: `Lead added from ${String(lead.source || 'unknown source').replace(/_/g, ' ').toLowerCase()}`, at: lead.createdAt }
  ].sort((a, b) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime());

  return (
    <div className="fixed inset-y-0 right-0 w-full md:w-[600px] bg-slate-50 shadow-2xl z-50 flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-300">
      {/* Header Panel */}
      <div className="p-6 bg-white border-b border-slate-100 flex items-start justify-between">
        <div className="flex gap-4">
          <div className="w-16 h-16 rounded-2xl bg-indigo-600 flex items-center justify-center text-white text-2xl font-black shadow-lg shrink-0">
            {lead.name.charAt(0)}
          </div>
          <div className="space-y-1">
            <h2 className="text-2xl font-bold text-slate-900 leading-tight">{lead.name}</h2>
            <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${getStageColor(lead.stage)}`}>
              {lead.stage}
            </span>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
              <History size={12} />
              Last updated: {lead.updatedAt ? new Date(lead.updatedAt).toLocaleDateString() : 'Never'}
            </div>
          </div>
        </div>
        <button onClick={onClose} title="Close" className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-400">
          <X size={24} />
        </button>
      </div>

      {/* Tabs Navigation */}
      <div className="flex bg-white border-b border-slate-100 px-6 scrollbar-hide overflow-x-auto">
        {[
          { id: 'profile', label: 'Profile', icon: UserIcon },
          { id: 'preferences', label: 'Preferences', icon: Globe },
          { id: 'timeline', label: 'Timeline', icon: Activity },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`
              flex items-center gap-2 px-6 py-4 text-xs font-black uppercase tracking-widest border-b-2 transition-all whitespace-nowrap
              ${activeTab === tab.id ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-400 hover:text-slate-600'}
            `}
          >
            <tab.icon size={14} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-8 scrollbar-hide">
        {activeTab === 'profile' && (
          <>
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className={HEADING}>Student Details</h3>
                {isAdmin && !editing && (
                  <button
                    onClick={() => { setFields(editFieldsOf(lead)); setEditing(true); }}
                    className="text-xs font-bold text-indigo-600 hover:underline"
                  >
                    Edit Details
                  </button>
                )}
              </div>
              <div className={`${CARD} space-y-3`}>
                {editing ? (
                  <>
                    {([
                      ['name', 'Full name'],
                      ['phone', 'Phone'],
                      ['email', 'Email'],
                      ['countries', 'Countries (separate with commas)'],
                      ['programs', 'Programs (separate with commas)']
                    ] as const).map(([key, label]) => (
                      <label key={key} className="block text-[10px] text-slate-400 font-bold uppercase">
                        {label}
                        <input name={key} className={INPUT} value={fields[key]} onChange={e => setFields({ ...fields, [key]: e.target.value })} />
                      </label>
                    ))}
                    <div className="flex justify-end gap-2">
                      <button onClick={() => setEditing(false)} className="px-4 py-2 text-xs font-bold text-slate-500">Cancel</button>
                      <button onClick={saveDetails} disabled={saving} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-bold disabled:opacity-60">
                        {saving ? 'Saving...' : 'Save Details'}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-[10px] text-slate-400 font-bold">FULL NAME</div>
                      <div className="text-sm font-bold text-slate-900">{lead.name}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 font-bold">PHONE</div>
                      <a href={`tel:${lead.phone}`} className="text-sm font-bold text-indigo-600 hover:underline">{lead.phone}</a>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-[10px] text-slate-400 font-bold">EMAIL</div>
                      <div className="text-sm font-bold text-slate-900 break-all">
                        {!lead.email || lead.email.endsWith('@noemail.local') ? 'Not provided' : lead.email}
                      </div>
                    </div>
                    {lead.referredBy && (
                      <div className="sm:col-span-2">
                        <div className="text-[10px] text-slate-400 font-bold">REFERRED BY</div>
                        <div className="text-sm font-bold text-slate-900">{lead.referredBy}</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>

            <section className={`${CARD} flex items-center gap-3`}>
              <div className={`p-2 rounded-xl ${lead.consentStatus ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>
                {lead.consentStatus ? <ShieldCheck size={20} /> : <ShieldAlert size={20} />}
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Communication Consent</div>
                <div className="text-xs text-slate-500">
                  {lead.consentStatus
                    ? `Given${lead.consentDate ? ` on ${new Date(lead.consentDate).toLocaleDateString()}` : ''}`
                    : 'Not recorded'}
                </div>
              </div>
            </section>

            <section className="space-y-4">
              <h3 className={HEADING}>Current Owner</h3>
              <div className={`${CARD} flex items-center gap-3`}>
                <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-500 shrink-0">
                  {lead.assignedTo ? assigneeName.charAt(0) : '?'}
                </div>
                {isAdmin ? (
                  <select
                    aria-label="Lead owner"
                    className={INPUT}
                    value={assignee ? lead.assignedTo : ''}
                    disabled={saving}
                    onChange={e => e.target.value && save({ assignedTo: e.target.value })}
                  >
                    <option value="">{assignee ? 'Select staff member' : assigneeName}</option>
                    {users.map(u => <option key={u._id} value={u._id}>{u.name} ({u.role.replace(/_/g, ' ')})</option>)}
                  </select>
                ) : (
                  <div className="text-sm font-bold text-slate-900">{assigneeName}</div>
                )}
              </div>
            </section>

            <section className="space-y-4">
              <h3 className={HEADING}>Notes</h3>
              <div className={`${CARD} space-y-3`}>
                <textarea
                  aria-label="Lead notes"
                  rows={4}
                  className={INPUT}
                  value={notes}
                  disabled={!canUpdate}
                  onChange={e => setNotes(e.target.value)}
                  placeholder={canUpdate ? 'Add notes about this student...' : 'No notes'}
                />
                {canUpdate && (
                  <button
                    onClick={() => save({ notes })}
                    disabled={saving || notes === (lead.notes || '')}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-bold disabled:opacity-40"
                  >
                    <FileText size={14} /> Save Notes
                  </button>
                )}
              </div>
            </section>
          </>
        )}

        {activeTab === 'preferences' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className={`${CARD} space-y-3`}>
              <div className="flex items-center gap-2 text-indigo-600 font-black text-xs uppercase tracking-widest">
                <Globe size={16} /> Countries
              </div>
              {lead.countryPreference.length > 0
                ? lead.countryPreference.map((c: string) => <div key={c} className="text-sm font-bold text-slate-700">{c}</div>)
                : <div className="text-sm text-slate-500">Not specified</div>}
            </div>
            <div className={`${CARD} space-y-3`}>
              <div className="flex items-center gap-2 text-amber-600 font-black text-xs uppercase tracking-widest">
                <GraduationCap size={16} /> Program
              </div>
              <div className="text-sm font-bold text-slate-700">{lead.program}</div>
            </div>
            <div className={CARD}>
              <div className="text-[10px] text-slate-400 font-bold uppercase">Interest level</div>
              <div className="text-sm font-bold text-slate-900">{lead.interestLevel || 'Not specified'}</div>
            </div>
            <div className={CARD}>
              <div className="text-[10px] text-slate-400 font-bold uppercase">Location</div>
              <div className="text-sm font-bold text-slate-900">{lead.location || 'Not specified'}</div>
            </div>
          </section>
        )}

        {activeTab === 'timeline' && (
          <section className="space-y-4">
            <h3 className={HEADING}>Activity History</h3>
            {history.map((item, idx) => (
              <div key={idx} className={`${CARD} flex justify-between items-start gap-4`}>
                <div>
                  <div className="text-sm font-bold text-slate-900">{item.text}</div>
                  {item.by && <div className="text-xs text-slate-500">by {item.by}</div>}
                </div>
                <div className="text-xs text-slate-400 whitespace-nowrap">{item.at ? new Date(item.at).toLocaleString() : ''}</div>
              </div>
            ))}
          </section>
        )}
      </div>

      {canUpdate && (
        <>
          <div className="p-6 bg-white border-t border-slate-100 space-y-3">
            <label className={`flex items-center justify-between ${HEADING}`}>
              Next Follow-up
              <Calendar size={14} />
            </label>
            <input
              type="date"
              aria-label="Next follow-up date"
              className="w-full bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              value={lead.followUpDate ? String(lead.followUpDate).slice(0, 10) : ''}
              disabled={saving}
              onChange={e => /^2\d{3}-/.test(e.target.value) && save({ followUpDate: e.target.value })}
            />
            <select
              aria-label="Lead stage"
              className="w-full bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 text-sm font-bold text-slate-900"
              value={lead.stage}
              disabled={saving}
              onChange={e => save({ pipeline: e.target.value })}
            >
              {Object.values(LeadStage).map(stage => <option key={stage} value={stage}>{stage}</option>)}
            </select>
          </div>

          <div className="p-4 bg-slate-900 flex gap-2 shrink-0 overflow-x-auto no-scrollbar">
            {[
              { stage: LeadStage.QUALIFIED, label: 'Qualify Lead', icon: CheckCircle, color: 'bg-indigo-600 hover:bg-indigo-500' },
              { stage: LeadStage.CONVERTED, label: 'Converted', icon: GraduationCap, color: 'bg-emerald-600 hover:bg-emerald-500' },
              { stage: LeadStage.LOST, label: 'Mark Lost', icon: XCircle, color: 'bg-slate-800 hover:bg-slate-700' }
            ].map(action => (
              <button
                key={action.stage}
                onClick={() => save({ pipeline: action.stage })}
                disabled={saving || lead.stage === action.stage}
                className={`disabled:opacity-50 flex-1 flex items-center justify-center gap-2 py-3 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap min-w-[110px] ${action.color}`}
              >
                <action.icon size={14} /> {action.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default LeadDetail;
