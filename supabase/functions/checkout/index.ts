import { handleCheckout } from '../_shared/payments.js';

Deno.serve((request: Request) => handleCheckout(request, Deno.env.toObject()));
