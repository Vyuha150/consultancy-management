import React, { useEffect, useState } from 'react';
import { AlertCircle, Plus, Search } from 'lucide-react';

interface ReferralManagementProps {
  onLeadClick: (lead: any) => void;
  refreshKey: number;
}

const EMPTY = { name: '', phone: '', email: '', referredBy: '' };
const INPUT = 'w-full mt-1 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none';

/** Students who came through a referral, and who referred them. */
const ReferralManagement: React.FC<ReferralManagementProps> = ({ onLeadClick, refreshKey }) => {
  const [referrals, setReferrals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchReferrals = async () => {
    try {
      const response = await fetch('/api/leads?source=REFERRAL');
      if (!response.ok) throw new Error();
      setReferrals(await response.json());
      setError('');
    } catch {
      setError('Could not load referrals. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchReferrals(); }, [refreshKey]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          email: form.email || `${form.phone.replace(/\D/g, '')}@noemail.local`,
          source: 'REFERRAL'
        })
      });
      if (response.ok) {
        setForm(null);
        fetchReferrals();
      } else {
        const data = await response.json().catch(() => null);
        alert(data?.error || 'Failed to add the referral');
      }
    } catch {
      alert('Failed to add the referral');
    } finally {
      setSaving(false);
    }
  };

  const converted = referrals.filter(r => r.pipeline === 'CONVERTED').length;
  const lost = referrals.filter(r => r.pipeline === 'LOST').length;
  const search = searchTerm.toLowerCase();
  const visible = referrals.filter(r =>
    [r.name, r.phone, r.referredBy].some(value => String(value || '').toLowerCase().includes(search))
  );

  return (
    <div className="flex flex-col h-full gap-6">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900">Referral Network</h1>
          <p className="text-sm text-slate-500 font-medium">Add referred students and follow their progress.</p>
        </div>
        <button onClick={() => setForm(EMPTY)} className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-bold hover:bg-indigo-700">
          <Plus size={16} /> Add Referral
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ['Total Referrals', referrals.length],
          ['In Progress', referrals.length - converted - lost],
          ['Converted', converted],
          ['Lost', lost]
        ].map(([label, value]) => (
          <div key={label} className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
            <div className="text-xs font-bold text-slate-400 uppercase">{label}</div>
            <div className="text-3xl font-black text-slate-900 mt-1">{loading ? '...' : value}</div>
          </div>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-4 bg-rose-50 text-rose-700 rounded-xl text-sm font-semibold">
          <AlertCircle size={18} /> {error}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center gap-2">
          <Search size={18} className="text-slate-400" />
          <input
            type="text"
            placeholder="Search by student, phone or who referred them..."
            className="flex-1 outline-none text-sm"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold text-slate-400 uppercase">
              <tr>{['Student', 'Phone', 'Referred By', 'Stage', 'Added'].map(h => <th key={h} className="px-6 py-4">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map(referral => (
                <tr key={referral._id} onClick={() => onLeadClick(referral)} className="hover:bg-slate-50 cursor-pointer">
                  <td className="px-6 py-4 font-bold text-slate-900">{referral.name}</td>
                  <td className="px-6 py-4 text-slate-600">{referral.phone}</td>
                  <td className="px-6 py-4 text-slate-600">{referral.referredBy || '-'}</td>
                  <td className="px-6 py-4 font-semibold text-indigo-600">{referral.pipeline}</td>
                  <td className="px-6 py-4 text-slate-500">{referral.createdAt ? new Date(referral.createdAt).toLocaleDateString() : '-'}</td>
                </tr>
              ))}
              {!loading && visible.length === 0 && (
                <tr><td colSpan={5} className="px-6 py-12 text-center text-slate-400">No referrals found</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {form && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <form onSubmit={handleAdd} className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-black text-slate-900">Add Referral</h3>
            {([
              ['name', 'Student name *', 'text', true],
              ['phone', 'Phone number *', 'tel', true],
              ['email', 'Email', 'email', false],
              ['referredBy', 'Referred by *', 'text', true]
            ] as const).map(([key, label, type, required]) => (
              <label key={key} className="block text-xs font-bold text-slate-600">
                {label}
                <input name={key} type={type} required={required} className={INPUT} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} />
              </label>
            ))}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setForm(null)} className="px-4 py-2 text-sm font-bold text-slate-500">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold disabled:opacity-60">
                {saving ? 'Saving...' : 'Save Referral'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ReferralManagement;
