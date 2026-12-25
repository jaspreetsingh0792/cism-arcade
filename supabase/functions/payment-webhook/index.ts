import { handleWebhook } from '../_shared/payments.js';

Deno.serve((request: Request) => handleWebhook(request, Deno.env.toObject()));
