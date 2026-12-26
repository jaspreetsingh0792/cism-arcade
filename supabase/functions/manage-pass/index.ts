import { handleManage } from '../_shared/payments.js';

Deno.serve((request: Request) => handleManage(request, Deno.env.toObject()));
