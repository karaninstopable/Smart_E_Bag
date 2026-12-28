// Rupee amount with Indian digit grouping, e.g. 10000 -> "₹10,000.00"
export const inr = (n) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// "Customer (0001)" -> "Customer"; first word of a name for greetings
export const firstName = (name = '') => String(name).replace(/\(.*?\)/g, '').trim().split(/\s+/)[0] || 'there';

// Two-letter initials for the avatar
export const initials = (name = '') =>
  String(name).replace(/\(.*?\)/g, '').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'U';

export const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export const shortDate = (d) =>
  new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
