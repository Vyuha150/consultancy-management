import Head from 'next/head';
import { useRouter } from 'next/router';
import React, { useEffect, useState } from 'react';

const EMPTY = { name: '', phone: '', email: '', country: '', program: '', consent: false, website: '' };
const FIELD = 'w-full mt-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none';

/** Public enquiry form that students open from a shared link. */
export default function PublicForm() {
  const { id } = useRouter().query;
  const [info, setInfo] = useState<any>(null);
  const [values, setValues] = useState(EMPTY);
  const [error, setError] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'sending' | 'done' | 'closed'>('loading');

  useEffect(() => {
    if (!id) return;
    fetch(`/api/public/form/${id}`)
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setInfo(data);
        setState('ready');
      })
      .catch(err => { setError(err.message || 'This form could not be loaded'); setState('closed'); });
  }, [id]);

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setValues({ ...values, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setState('sending');
    try {
      const res = await fetch(`/api/public/form/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setState('done');
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.');
      setState('ready');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <Head><title>{info?.title || 'Enquiry form'}</title><meta name="viewport" content="width=device-width, initial-scale=1" /></Head>
      <div className="w-full max-w-md bg-white rounded-3xl shadow-sm border border-slate-100 p-6 md:p-8">
        {state === 'loading' && <p className="text-center text-slate-500">Loading...</p>}
        {state === 'closed' && <p className="text-center font-semibold text-slate-700">{error}</p>}
        {state === 'done' && (
          <div className="text-center space-y-2">
            <h1 className="text-2xl font-bold text-slate-900">Thank you!</h1>
            <p className="text-slate-600">We have received your details and will contact you soon.</p>
          </div>
        )}
        {(state === 'ready' || state === 'sending') && (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">{info.title}</h1>
              {info.description && <p className="text-sm text-slate-500 mt-1">{info.description}</p>}
              {info.eventDate && (
                <p className="text-sm font-semibold text-indigo-600 mt-2">
                  {new Date(info.eventDate).toLocaleDateString()}{info.location ? ` • ${info.location}` : ''}
                </p>
              )}
            </div>
            <label className="block text-sm font-semibold text-slate-700">Full name *
              <input name="name" className={FIELD} value={values.name} onChange={set('name')} maxLength={100} required />
            </label>
            <label className="block text-sm font-semibold text-slate-700">Phone number *
              <input name="phone" type="tel" className={FIELD} value={values.phone} onChange={set('phone')} maxLength={20} required />
            </label>
            <label className="block text-sm font-semibold text-slate-700">Email
              <input name="email" type="email" className={FIELD} value={values.email} onChange={set('email')} maxLength={150} />
            </label>
            <label className="block text-sm font-semibold text-slate-700">Preferred country
              <input name="country" className={FIELD} value={values.country} onChange={set('country')} maxLength={60} />
            </label>
            <label className="block text-sm font-semibold text-slate-700">Program you want to study
              <input name="program" className={FIELD} value={values.program} onChange={set('program')} maxLength={100} />
            </label>
            <input name="website" className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" value={values.website} onChange={set('website')} />
            <label className="flex items-start gap-3 text-xs text-slate-600">
              <input name="consent" type="checkbox" className="mt-0.5 w-4 h-4" checked={values.consent} onChange={set('consent')} required />
              I agree to be contacted by phone, WhatsApp or email about my enquiry.
            </label>
            {error && <p className="text-sm font-semibold text-rose-600">{error}</p>}
            <button type="submit" disabled={state === 'sending'} className="w-full py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 disabled:opacity-60">
              {state === 'sending' ? 'Sending...' : 'Submit'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
