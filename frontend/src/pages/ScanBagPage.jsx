import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { CheckCircle2, Loader2, XCircle, ImagePlus, Link2, CameraOff } from 'lucide-react';
import apiClient from '../services/apiClient';

// The QR on the bag encodes https://<app>/pair?t=<token>. Accept that URL,
// or a bare token pasted by hand.
const extractToken = (text) => {
  try {
    const t = new URL(text).searchParams.get('t');
    if (t) return t;
  } catch {
    /* not a URL */
  }
  return /^[A-Za-z0-9_-]{20,}$/.test(text.trim()) ? text.trim() : null;
};

/**
 * In-app camera scanner for the dynamic QR shown on a Smart E-Bag's OLED.
 * Scanning claims the one-time token, which starts the shopping session on
 * that bag for the logged-in user. Camera access needs HTTPS (or localhost).
 */
export default function ScanBagPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState('starting'); // starting | scanning | pairing | done | error
  const [message, setMessage] = useState('');
  const [manual, setManual] = useState('');
  const scannerRef = useRef(null);
  const handled = useRef(false);

  const claim = async (token) => {
    if (handled.current) return;
    handled.current = true;
    setStatus('pairing');
    try {
      await stopScanner();
      const res = await apiClient.post('/devices/pair', { token });
      setStatus('done');
      setMessage(res?.message || 'Bag connected');
      setTimeout(() => navigate('/bag', { replace: true }), 1000);
    } catch (err) {
      handled.current = false;
      setStatus('error');
      setMessage(err.message);
    }
  };

  const stopScanner = async () => {
    const s = scannerRef.current;
    scannerRef.current = null;
    if (s) {
      try {
        if (s.isScanning) await s.stop();
        s.clear();
      } catch {
        /* already stopped */
      }
    }
  };

  const startScanner = async () => {
    handled.current = false;
    setMessage('');
    setStatus('starting');

    if (!window.isSecureContext) {
      setStatus('error');
      setMessage('The live camera needs a secure (https) connection. Open this site with https://, or take a photo of the QR below.');
      return;
    }

    const onDecoded = (text) => {
      const token = extractToken(text);
      if (token) claim(token);
    };
    const config = {
      fps: 10,
      // scan box scales with the video so it is never larger than the phone's view
      qrbox: (w, h) => {
        const side = Math.max(150, Math.floor(Math.min(w, h) * 0.75));
        return { width: side, height: side };
      },
    };

    try {
      const scanner = new Html5Qrcode('qr-reader', { experimentalFeatures: { useBarCodeDetectorIfSupported: true }, verbose: false });
      scannerRef.current = scanner;
      try {
        await scanner.start({ facingMode: 'environment' }, config, onDecoded, () => {});
      } catch (firstErr) {
        // Some phones reject facingMode: pick a camera from the list instead (prefer the back one)
        const cams = await Html5Qrcode.getCameras();
        if (!cams?.length) throw firstErr;
        const back = cams.find((c) => /back|rear|environment/i.test(c.label)) || cams[cams.length - 1];
        await scanner.start(back.id, config, onDecoded, () => {});
      }
            try {
        await scannerRef.current?.applyVideoConstraints({ advanced: [{ zoom: 2 }] });
      } catch {
        /* this phone does not support zoom */
      }
      setStatus('scanning');
    } catch (err) {
      const name = err?.name || '';
      const hint =
        name === 'NotAllowedError' || /permission|denied/i.test(String(err))
          ? 'Camera permission was denied. Allow the camera for this site in your browser settings and try again.'
          : name === 'NotFoundError' || /no camera|not found/i.test(String(err))
          ? 'No camera was found on this device.'
          : name === 'NotReadableError'
          ? 'The camera is being used by another app. Close it and try again.'
          : `Could not open the camera (${err?.message || err}).`;
      setStatus('error');
      setMessage(`${hint} You can also take a photo of the QR below.`);
    }
  };

  useEffect(() => {
    startScanner();
    return () => {
      stopScanner();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Take / choose a photo of the QR; works when the live camera view is blocked
  const scanPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatus('pairing');
    setMessage('');
    try {
      await stopScanner();
      const reader = new Html5Qrcode('qr-file-reader', { verbose: false });
      const text = await reader.scanFile(file, false);
      const token = extractToken(text);
      if (!token) throw new Error('That photo has a QR code, but not a Smart E-Bag one.');
      claim(token);
    } catch (err) {
      setStatus('error');
      setMessage(typeof err === 'string' ? 'No QR code found in that photo. Try again, closer and with the whole QR in view.' : err.message);
    }
  };

  const submitManual = (e) => {
    e.preventDefault();
    const token = extractToken(manual);
    if (!token) {
      setStatus('error');
      setMessage('That does not look like a bag QR link.');
      return;
    }
    claim(token);
  };

  return (
    <div className="mx-auto max-w-md space-y-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Scan your bag</h1>
        <p className="text-sm text-slate-500">Point the camera at the QR code on the bag&apos;s screen.</p>
      </div>

      <div className="card p-3">
        <div className="relative mx-auto aspect-square w-full max-w-[320px]">
          <div id="qr-reader" className="h-full w-full overflow-hidden rounded-xl bg-slate-900" />
          {status === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-slate-900 text-slate-400">
              <CameraOff className="h-10 w-10" />
              <span className="text-xs">Camera unavailable</span>
            </div>
          )}
        </div>

        <div className="mt-3 min-h-[2.5rem] text-center text-sm">
          {status === 'starting' && (
            <p className="flex items-center justify-center gap-2 text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Starting camera...
            </p>
          )}
          {status === 'scanning' && <p className="text-slate-500">Looking for a Smart E-Bag QR code...</p>}
          {status === 'pairing' && (
            <p className="flex items-center justify-center gap-2 font-medium text-brand-700">
              <Loader2 className="h-4 w-4 animate-spin" /> Connecting to your bag...
            </p>
          )}
          {status === 'done' && (
            <p className="flex items-center justify-center gap-2 font-medium text-emerald-600">
              <CheckCircle2 className="h-4 w-4" /> {message}
            </p>
          )}
          {status === 'error' && (
            <div className="space-y-1.5">
              <p className="flex items-start justify-center gap-2 text-left text-red-600">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{message}</span>
              </p>
              <button onClick={startScanner} className="text-sm font-semibold text-brand-700 hover:underline">
                Try the camera again
              </button>
            </div>
          )}
        </div>
      </div>

      <label className="btn-secondary w-full cursor-pointer">
        <ImagePlus className="h-4 w-4" />
        Camera not working? Scan from a photo
        <input type="file" accept="image/*" capture="environment" onChange={scanPhoto} className="hidden" />
      </label>
      <div id="qr-file-reader" className="hidden" />

      <details className="card group px-4 py-3">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-slate-600">
          <Link2 className="h-4 w-4" />
          Have the bag link instead?
        </summary>
        <form onSubmit={submitManual} className="mt-3 flex gap-2">
          <input
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            placeholder="Paste the link here"
            className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
          />
          <button type="submit" className="btn-primary px-4">
            Connect
          </button>
        </form>
      </details>
    </div>
  );
}
