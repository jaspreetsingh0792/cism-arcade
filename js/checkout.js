/**
 * Buying an exam pass with Paddle or Stripe. OFF while CONFIG.passExams is empty.
 * The server (supabase/functions/checkout) picks the provider and the price; this file only opens what it returns.
 * A pass appears only after the provider's signed webhook, never because of anything the browser says.
 */
export function onSale(config, exam) {
  return Array.isArray(config?.passExams) && config.passExams.includes(exam);
}

let paddle = null;
function loadPaddle(config) {
  paddle ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    script.onload = () => {
      if (config.paddleSandbox) window.Paddle.Environment.set('sandbox');
      window.Paddle.Initialize({ token: config.paddleToken });
      resolve(window.Paddle);
    };
    script.onerror = () => { paddle = null; reject(new Error('Paddle did not load')); };
    document.head.append(script);
  });
  return paddle;
}

/** Opens the provider's checkout. Returns '' once it is open, else 'limited' or 'error'. */
export async function openCheckout({ supabase, config, exam, currency, go = (url) => location.assign(url), paddleJs = loadPaddle }) {
  try {
    const { data, error } = await supabase.functions.invoke('checkout', { body: { exam, currency, consent: true } });
    if (error) return error.context?.status === 429 ? 'limited' : 'error';
    if (data?.provider === 'stripe' && String(data.url).startsWith('https://checkout.stripe.com/')) {
      go(data.url);
      return '';
    }
    if (data?.provider === 'paddle' && data.transactionId) {
      const Paddle = await paddleJs(config);
      Paddle.Checkout.open({
        transactionId: data.transactionId,
        settings: { successUrl: `${location.origin}/?exam=${exam}&checkout=done#/pass` }
      });
      return '';
    }
  } catch { /* offline, blocked script or function not deployed */ }
  return 'error';
}
