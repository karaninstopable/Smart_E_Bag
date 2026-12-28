import React, { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { io } from 'socket.io-client';
import axios from 'axios';

/**
 * Software stand-in for the clip-on bag's OLED screen, so the full QR login
 * flow can be tested in a browser before the ESP32 exists. It talks to the
 * backend exactly like the real hardware will: device headers + pairing API.
 * Not linked from the app menu - open /device-sim directly.
 */
const STORE_KEY = 'ebag_device_sim';

const loadSaved = () => {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
  } catch {
    return {};
  }
};

export default function DeviceSimulatorPage() {
  const saved = loadSaved();
  const [deviceId, setDeviceId] = useState(/^BAG-\d+$/.test(saved.deviceId || '') ? saved.deviceId : 'BAG-101');
  const [secret, setSecret] = useState(saved.secret || '');
  const [pairing, setPairing] = useState(null); // { token, qrUrl, expiresAt }
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [paired, setPaired] = useState(null); // { userName }
  const [error, setError] = useState('');
  const [cart, setCart] = useState({ total: 0, grand: 0, balance: 0, count: 0 });
  const [notice, setNotice] = useState('');
  const [products, setProducts] = useState([]);
  const [ended, setEnded] = useState(null); // goodbye screen after a session ends
  const requestQrRef = useRef(null);
  const startNextBagRef = useRef(null);
  const deviceIdRef = useRef(deviceId);
  deviceIdRef.current = deviceId;
  const socketRef = useRef(null);

  const headers = { 'x-device-id': deviceId, 'x-device-secret': secret };

  const requestQr = useCallback(async (force = false) => {
    setError('');
    setPaired(null);
    try {
      const res = await axios.post('/api/devices/pairing', { force }, { headers });
      setPairing(res.data.data);
      localStorage.setItem(STORE_KEY, JSON.stringify({ deviceId, secret }));
    } catch (err) {
      setPairing(null);
      setError(err.response?.data?.message || err.message);
    }
  }, [deviceId, secret]); // eslint-disable-line react-hooks/exhaustive-deps

  requestQrRef.current = requestQr;

  // Zero-setup demo (dev server only): registers a demo bag with the backend and
  // shows its QR immediately. Falls back to the manual form if that is off.
  const bootBag = useCallback(async (id) => {
    const boot = await axios.post('/api/devices/dev-bootstrap', { deviceId: id });
    const { deviceId: bagId, secret: sec } = boot.data.data;
    const res = await axios.post(
      '/api/devices/pairing',
      { force: true },
      { headers: { 'x-device-id': bagId, 'x-device-secret': sec } }
    );
    setDeviceId(bagId);
    setSecret(sec);
    setPaired(null);
    setError('');
    setPairing(res.data.data);
    localStorage.setItem(STORE_KEY, JSON.stringify({ deviceId: bagId, secret: sec }));
  }, []);

  // Each new shopper gets a different physical bag: BAG-101 -> BAG-102 -> ...
  const startNextBag = useCallback(async () => {
    const n = Number(String(deviceIdRef.current).match(/(\d+)$/)?.[1] || 100) + 1;
    try {
      await bootBag(`BAG-${n}`);
    } catch {
      requestQrRef.current?.(false); // production/manual mode: reuse the same bag
    }
  }, [bootBag]);
  startNextBagRef.current = startNextBag;

  useEffect(() => {
    bootBag(deviceIdRef.current).catch(() => {
      /* not in dev mode: use the manual device ID / secret form */
    });
  }, [bootBag]);

  // Countdown, and auto-refresh the QR shortly before it expires.
  useEffect(() => {
    if (!pairing || paired) return undefined;
    const tick = setInterval(() => {
      const left = Math.round((new Date(pairing.expiresAt) - Date.now()) / 1000);
      setSecondsLeft(Math.max(left, 0));
      if (left <= 5) requestQr(false);
    }, 1000);
    return () => clearInterval(tick);
  }, [pairing, paired, requestQr]);

  // Listen for the phone scanning this specific QR.
  useEffect(() => {
    if (!pairing?.token) return undefined;
    const socket = io('/', { withCredentials: true });
    socketRef.current = socket;
    socket.on('connect', () => socket.emit('pair:join', pairing.token));
    socket.on('pair_success', (data) => {
      setPaired(data);
      setCart({ total: 0, grand: 0, balance: data.balance ?? 0, count: 0 });
      socket.emit('session:join', data.sessionId); // live cart updates for the OLED
    });
    socket.on('cart_update', (d) => {
      setNotice(`${d.action === 'added' ? '+' : '-'} ${d.product?.name || 'item'}`);
      setCart({
        total: d.session.totalAmount,
        grand: d.totals?.grandTotal ?? d.session.totalAmount,
        balance: d.totals?.balance ?? 0,
        count: d.session.items.length
      });
    });
    // Session over (checkout, exit, idle timeout...): log the shopper off this
    // device, say goodbye briefly, then show a NEW QR for the next shopper.
    socket.on('session_ended', (d) => {
      setPaired(null);
      setNotice('');
      setCart({ total: 0, grand: 0, balance: 0, count: 0 });
      setEnded(d); // thank-you banner, shown under the new QR
      setTimeout(() => setEnded(null), 5000);
      startNextBagRef.current?.(); // new bag number + new QR right away
    });
    socket.on('balance_low', (d) => setNotice(`INSUFFICIENT BALANCE: add Rs ${Number(d.needed).toFixed(2)}`));
    return () => socket.disconnect();
  }, [pairing?.token]);

  // Product list for the demo scan buttons (public endpoint)
  useEffect(() => {
    axios
      .get('/api/products', { params: { limit: 100 } })
      .then((res) => setProducts(res.data?.data?.products || []))
      .catch(() => {});
  }, []);

  // Messages on the "OLED" disappear after a few seconds
  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(''), 7000);
    return () => clearTimeout(t);
  }, [notice]);

  // Sends a tag read exactly like the real RFID reader will (device headers).
  const scanTag = async (rfidTag) => {
    try {
      await axios.post('/api/rfid/scan', { rfidTag }, { headers });
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setNotice(/insufficient/i.test(msg) ? 'INSUFFICIENT BALANCE: item not added' : msg);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-6 text-white">
      <p className="text-xs uppercase tracking-widest text-slate-400 mb-3">Smart E-Bag device simulator</p>

      {/* The "OLED" */}
      <div className="w-[320px] rounded-2xl bg-black border-4 border-slate-700 p-5 text-center shadow-2xl">
        {!pairing && !paired && (
          <p className="text-sm text-slate-400 py-10">Device idle. Press "Show login QR".</p>
        )}

        {pairing && !paired && (
          <>
            <p className="text-xs text-slate-300 mb-2">Scan to start shopping</p>
            <div className="bg-white p-3 rounded-lg inline-block">
              <QRCodeSVG value={pairing.qrUrl} size={190} />
            </div>
            <p className="text-xs text-slate-400 mt-2">{deviceId} &middot; refreshes in {secondsLeft}s</p>
            <p className="text-[10px] text-slate-500 mt-1 break-all">Phone address: {new URL(pairing.qrUrl).origin}</p>
            {ended && (
              <p className="text-emerald-400 text-xs mt-2">
                {ended.reason === 'checkout_complete'
                  ? `Previous shopper paid Rs ${Number(ended.totalAmount || 0).toFixed(2)}. Thank you!`
                  : 'Previous shopper logged out.'}
              </p>
            )}
          </>
        )}

        {paired && (
          <div className="py-3 space-y-1 font-mono">
            <p className="text-emerald-400 text-xs">{paired.userName} &middot; {deviceId}</p>
            <p className="text-white text-3xl font-bold">Rs {cart.grand.toFixed(2)}</p>
            <p className="text-slate-400 text-xs">{cart.count} item(s) incl. tax</p>
            <p className="text-sky-300 text-sm pt-2">Balance: Rs {Number(cart.balance).toFixed(2)}</p>
            <p className={`text-xs min-h-[2rem] pt-1 font-bold ${/insufficient|payment in progress|no active/i.test(notice) ? 'text-red-400' : 'text-amber-300'}`}>{notice}</p>
          </div>
        )}
      </div>

      {error && <p className="mt-4 text-sm text-red-400 max-w-sm text-center">{error}</p>}

      {/* Controls (not part of the real device) */}
      <div className="mt-6 w-full max-w-sm space-y-3">
        <div className="flex gap-2">
          <input
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value.toUpperCase())}
            placeholder="Device ID"
            className="w-1/3 px-3 py-2 rounded-lg bg-slate-800 border border-slate-600 text-sm"
          />
          <input
            value={secret}
            onChange={(e) => setSecret(e.target.value.trim())}
            placeholder="Device secret"
            type="password"
            className="flex-1 px-3 py-2 rounded-lg bg-slate-800 border border-slate-600 text-sm"
          />
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => requestQr(false)}
            disabled={!deviceId || !secret}
            className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-sm font-bold"
          >
            Show login QR
          </button>
          <button
            onClick={() => requestQr(true)}
            disabled={!deviceId || !secret}
            title="Ends any active session on this bag and shows a new QR"
            className="py-2 px-4 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-sm font-bold"
          >
            Reset bag
          </button>
        </div>
        {paired && (
          <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
            {products
              .filter((p) => p.rfidTags?.length)
              .sort((x, y) => x.price - y.price)
              .map((p) => (
                <button
                  key={p._id}
                  onClick={() => scanTag(p.rfidTags[0])}
                  className="py-2 px-2 rounded-lg bg-sky-700 hover:bg-sky-600 text-xs font-bold text-left"
                >
                  {p.name} <span className="text-sky-200 font-normal">Rs {p.price}</span>
                </button>
              ))}
          </div>
        )}
        {pairing && !paired && (
          <p className="text-[11px] text-slate-500 break-all">
            Testing on one computer? Open this link in another tab: <a className="text-sky-400 underline" href={pairing.qrUrl} target="_blank" rel="noreferrer">{pairing.qrUrl}</a>
          </p>
        )}
      </div>
    </div>
  );
}
