// Loads Razorpay's checkout script once; resolves false if it cannot be loaded
export const loadRazorpay = () =>
  new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });

// Test-mode convenience: open the payment window on the Net Banking tab (UPI is not
// enabled on this Razorpay account). Live keys (rzp_live_...) get no prefill.
// If UPI gets enabled in the Razorpay dashboard, use { method: 'upi', vpa: 'success@razorpay' }.
export const testModePrefill = (keyId) =>
  String(keyId || '').startsWith('rzp_test_') ? { method: 'netbanking' } : {};
