import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Loader2, CheckCircle2, XCircle } from 'lucide-react';
import apiClient from '../services/apiClient';

/**
 * Opened when a customer scans the QR code on a Smart E-Bag.
 * Route is protected, so an unauthenticated phone is sent to login first and
 * returned here afterwards. Claims the one-time token, which starts the
 * shopping session and mirrors the account onto the bag.
 */
export default function PairPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('t');
  const [state, setState] = useState(token ? 'pairing' : 'error');
  const [message, setMessage] = useState(token ? '' : 'No pairing code found. Scan the QR on your bag again.');
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return; // guard against React StrictMode double-run
    started.current = true;

    apiClient
      .post('/devices/pair', { token })
      .then((res) => {
        setState('done');
        setMessage(res?.message || 'Bag connected');
        setTimeout(() => navigate('/bag', { replace: true }), 1200);
      })
      .catch((err) => {
        setState('error');
        setMessage(err.message);
      });
  }, [token, navigate]);

  return (
    <div className="max-w-md mx-auto mt-16 bg-white rounded-3xl shadow-lg border border-slate-200 p-8 text-center space-y-4">
      {state === 'pairing' && (
        <>
          <Loader2 className="w-12 h-12 mx-auto animate-spin text-brand-600" />
          <h1 className="text-xl font-extrabold text-slate-900">Connecting to your Smart E-Bag...</h1>
        </>
      )}
      {state === 'done' && (
        <>
          <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-600" />
          <h1 className="text-xl font-extrabold text-slate-900">{message}</h1>
          <p className="text-sm text-slate-500">Opening your live cart...</p>
        </>
      )}
      {state === 'error' && (
        <>
          <XCircle className="w-12 h-12 mx-auto text-red-500" />
          <h1 className="text-xl font-extrabold text-slate-900">Could not connect</h1>
          <p className="text-sm text-slate-600">{message}</p>
          <Link to="/bag" className="inline-block text-brand-600 font-bold text-sm">Go to Smart Bag</Link>
        </>
      )}
    </div>
  );
}
