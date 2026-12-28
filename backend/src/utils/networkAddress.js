import os from 'os';

// Adapters that are never the one a phone can reach (virtual machines, VPNs, Bluetooth...).
const VIRTUAL = /vethernet|virtual|vmware|vbox|hyper-v|docker|wsl|loopback|bluetooth|tailscale|zerotier|vpn|tap-|tun/i;
// Adapters most likely to be the real Wi-Fi / cable connection.
const PREFERRED = /wi-?fi|wlan|wireless|wl\d|ethernet|^en\d|eth\d/i;

const isPrivate = (ip) =>
  /^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);

/**
 * The laptop's current LAN address (what a phone on the same Wi-Fi / hotspot can open),
 * or null when it is offline. Read on every call, so it follows the laptop from
 * home Wi-Fi to college Wi-Fi to a phone hotspot without a restart.
 */
export const getLanIp = () => {
  const found = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    if (VIRTUAL.test(name)) continue;
    for (const a of addrs || []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      found.push({ name, ip: a.address, preferred: PREFERRED.test(name), priv: isPrivate(a.address) });
    }
  }
  found.sort((x, y) => Number(y.preferred) - Number(x.preferred) || Number(y.priv) - Number(x.priv));
  return found[0]?.ip || null;
};

/**
 * Base address put inside the bag's QR code.
 *  - PUBLIC_APP_URL=https://my-site.com  -> used as is (hosted / production)
 *  - PUBLIC_APP_URL=auto (or empty)      -> https://<current LAN IP>:<FRONTEND_PORT or 5173>
 */
export const getPublicAppUrl = () => {
  const configured = (process.env.PUBLIC_APP_URL || '').trim();
  if (configured && configured.toLowerCase() !== 'auto') return configured.replace(/\/$/, '');

  const ip = getLanIp();
  const port = process.env.FRONTEND_PORT || '5173';
  if (ip) return `https://${ip}:${port}`;
  return (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');
};
