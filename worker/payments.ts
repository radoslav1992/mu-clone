import { BUNDLES } from '../shared/data';
import { hmac, safeEqual, toHex, type UserRow } from './auth';
import { sandboxEnabled, type Env } from './env';
import { ApiError, assertSql, isAssertFailure, json, str } from './http';

const STRIPE_VERSION = '2026-12-16.endive';
const SIGNATURE_TOLERANCE_S = 300;

interface TxRow {
  id: string; user_id: string; provider: string; provider_ref: string | null; bundle_id: string;
  amount_cents: number; currency: string; shards: number; status: string;
}

// ---------------------------------------------------------------- checkout

export async function createCheckout(env: Env, url: URL, req: Request, user: UserRow, body: Record<string, unknown>) {
  const bundle = BUNDLES.find((b) => b.id === body.bundleId);
  if (!bundle) throw new ApiError(400, 'Unknown bundle.');
  const sandbox = sandboxEnabled(env, url);
  const provider = sandbox ? 'sandbox' : env.PAYMENT_PROVIDER;
  // In dev the page lives on Vite's port, so return to wherever the shopper came from.
  const origin = sandbox ? req.headers.get('origin') ?? url.origin : url.origin;
  const txId = crypto.randomUUID();

  let checkout: { url: string | null; ref: string };
  if (provider === 'sandbox') checkout = { url: null, ref: `sandbox_${txId}` };
  else if (provider === 'stripe') checkout = await stripeCheckout(env, origin, txId, user, bundle);
  else if (provider === 'lemonsqueezy') checkout = await lemonCheckout(env, origin, txId, user, bundle);
  else throw new ApiError(503, 'Payments are not set up on this server.');

  await env.DB.prepare(
    `INSERT INTO transactions (id, user_id, provider, provider_ref, bundle_id, amount_cents, currency, shards, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'usd', ?, 'pending', ?)`,
  ).bind(txId, user.id, provider, checkout.ref, bundle.id, bundle.cents, bundle.shards, Date.now()).run();
  return { transactionId: txId, sandbox, url: checkout.url };
}

type Bundle = (typeof BUNDLES)[number];

async function stripeCheckout(env: Env, origin: string, txId: string, user: UserRow, bundle: Bundle) {
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET) throw new ApiError(503, 'Payments are not set up on this server.');
  const form = new URLSearchParams({
    mode: 'payment',
    client_reference_id: txId,
    'metadata[transaction_id]': txId,
    'payment_intent_data[metadata][transaction_id]': txId,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': String(bundle.cents),
    'line_items[0][price_data][product_data][name]': `${bundle.name} (${bundle.shards} Astral Shards)`,
    success_url: `${origin}/?checkout=${txId}`,
    cancel_url: `${origin}/?checkout=cancelled`,
    integration_identifier: 'vaelmoor_shards_qmzvhtkw',
  });
  if (user.email) form.set('customer_email', user.email);
  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'content-type': 'application/x-www-form-urlencoded',
      'stripe-version': STRIPE_VERSION,
      'idempotency-key': txId,
    },
    body: form,
  });
  const data = await res.json<{ id?: string; url?: string; error?: { message?: string } }>();
  if (!res.ok || !data.id || !data.url) {
    console.error('Stripe checkout failed', res.status, data.error?.message);
    throw new ApiError(502, 'The payment provider did not respond. You have not been charged.');
  }
  return { url: data.url, ref: data.id };
}

async function lemonCheckout(env: Env, origin: string, txId: string, user: UserRow, bundle: Bundle) {
  const { LEMONSQUEEZY_API_KEY: key, LEMONSQUEEZY_STORE_ID: store, LEMONSQUEEZY_VARIANT_ID: variant } = env;
  if (!key || !store || !variant || !env.LEMONSQUEEZY_WEBHOOK_SECRET) throw new ApiError(503, 'Payments are not set up on this server.');
  const res = await fetch('https://api.lemonsqueezy.com/v1/checkouts', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, accept: 'application/vnd.api+json', 'content-type': 'application/vnd.api+json' },
    body: JSON.stringify({
      data: {
        type: 'checkouts',
        attributes: {
          custom_price: bundle.cents,
          product_options: { name: `${bundle.name} (${bundle.shards} Astral Shards)`, redirect_url: `${origin}/?checkout=${txId}` },
          checkout_data: { custom: { transaction_id: txId }, ...(user.email ? { email: user.email } : {}) },
        },
        relationships: {
          store: { data: { type: 'stores', id: store } },
          variant: { data: { type: 'variants', id: variant } },
        },
      },
    }),
  });
  const data = await res.json<{ data?: { id: string; attributes: { url: string } } }>();
  if (!res.ok || !data.data) {
    console.error('Lemon Squeezy checkout failed', res.status);
    throw new ApiError(502, 'The payment provider did not respond. You have not been charged.');
  }
  return { url: data.data.attributes.url, ref: data.data.id };
}

export async function checkoutStatus(env: Env, user: UserRow, id: string) {
  const tx = await env.DB.prepare('SELECT status, shards FROM transactions WHERE id = ? AND user_id = ?').bind(id, user.id).first<TxRow>();
  if (!tx) throw new ApiError(404, 'Purchase not found.');
  return { status: tx.status, shards: tx.shards };
}

// ---------------------------------------------------------------- fulfilment

interface Payment { eventId: string; transactionId: string; cents: number; currency: string }

/** Credits a paid transaction. Safe to call any number of times for the same payment. */
async function fulfil(env: Env, p: Payment, provider: string): Promise<'credited' | 'duplicate'> {
  const db = env.DB;
  const tx = await db.prepare('SELECT * FROM transactions WHERE id = ?').bind(p.transactionId).first<TxRow>();
  if (!tx) throw new ApiError(404, 'Unknown transaction.');
  if (tx.provider !== provider) throw new ApiError(400, 'Provider mismatch.');
  if (tx.status === 'completed') return 'duplicate';
  // The provider must have collected at least the bundle price. Tax can push the total higher.
  if (p.cents < tx.amount_cents || p.currency.toLowerCase() !== tx.currency) {
    console.error('Payment amount mismatch', { tx: tx.id, expected: tx.amount_cents, got: p.cents });
    throw new ApiError(400, 'Amount mismatch.');
  }
  try {
    await db.batch([
      assertSql(db, `EXISTS (SELECT 1 FROM transactions WHERE id = ? AND status != 'completed')`, tx.id),
      db.prepare(`UPDATE transactions SET status = 'completed', event_id = ?, completed_at = ? WHERE id = ?`).bind(p.eventId, Date.now(), tx.id),
      db.prepare('UPDATE users SET astral_shards = astral_shards + ? WHERE id = ?').bind(tx.shards, tx.user_id),
    ]);
  } catch (e) {
    if (isAssertFailure(e)) return 'duplicate';
    throw e;
  }
  return 'credited';
}

async function verifyStripe(secret: string, header: string, raw: string) {
  const parts = header.split(',').map((p) => p.trim().split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > SIGNATURE_TOLERANCE_S) return false;
  const expected = toHex(await hmac(secret, `${t}.${raw}`));
  return sigs.some((s) => safeEqual(s, expected));
}

/** Local only. Derived from JWT_SECRET so that it is never a constant anyone could read in the source. */
const sandboxSecret = async (env: Env) => toHex(await hmac(env.JWT_SECRET!, 'vaelmoor-sandbox-webhook'));

export async function paymentWebhook(env: Env, url: URL, req: Request) {
  const raw = await req.text();
  const stripeSig = req.headers.get('stripe-signature');
  const lemonSig = req.headers.get('x-signature');

  if (stripeSig) {
    let provider = '';
    if (env.STRIPE_WEBHOOK_SECRET && (await verifyStripe(env.STRIPE_WEBHOOK_SECRET, stripeSig, raw))) provider = 'stripe';
    else if (sandboxEnabled(env, url) && (await verifyStripe(await sandboxSecret(env), stripeSig, raw))) provider = 'sandbox';
    if (!provider) throw new ApiError(400, 'Invalid signature.');
    const event = JSON.parse(raw) as StripeEvent;
    const s = event.data.object;
    const txId = s.metadata?.transaction_id;
    if (!txId) return json({ received: true, ignored: true });
    if (event.type === 'checkout.session.async_payment_failed') {
      await env.DB.prepare(`UPDATE transactions SET status = 'failed' WHERE id = ? AND status = 'pending'`).bind(txId).run();
      return json({ received: true });
    }
    const paid = event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded';
    // Delayed payment methods complete the session while still unpaid. The later event fulfils those.
    if (!paid || s.payment_status === 'unpaid') return json({ received: true, ignored: true });
    const result = await fulfil(env, { eventId: event.id, transactionId: txId, cents: s.amount_total, currency: s.currency }, provider);
    return json({ received: true, result });
  }

  if (lemonSig) {
    const secret = env.LEMONSQUEEZY_WEBHOOK_SECRET;
    if (!secret || !safeEqual(lemonSig, toHex(await hmac(secret, raw)))) throw new ApiError(400, 'Invalid signature.');
    const event = JSON.parse(raw) as LemonEvent;
    const txId = event.meta.custom_data?.transaction_id;
    if (event.meta.event_name !== 'order_created' || event.data.attributes.status !== 'paid' || !txId) return json({ received: true, ignored: true });
    const a = event.data.attributes;
    const result = await fulfil(env, { eventId: `ls_${event.data.id}`, transactionId: txId, cents: a.total, currency: a.currency }, 'lemonsqueezy');
    return json({ received: true, result });
  }
  throw new ApiError(400, 'Missing signature.');
}

interface StripeEvent {
  id: string;
  type: string;
  data: { object: { metadata?: Record<string, string>; payment_status: string; amount_total: number; currency: string } };
}
interface LemonEvent {
  meta: { event_name: string; custom_data?: { transaction_id?: string } };
  data: { id: string; attributes: { status: string; total: number; currency: string } };
}

/** Plays the provider's part in local testing: builds a signed event and sends it through the webhook. */
export async function sandboxComplete(env: Env, url: URL, user: UserRow, body: Record<string, unknown>) {
  if (!sandboxEnabled(env, url)) throw new ApiError(404, 'Not found.');
  const tx = await env.DB.prepare(`SELECT * FROM transactions WHERE id = ? AND user_id = ? AND provider = 'sandbox'`)
    .bind(str(body.transactionId, 'transactionId'), user.id).first<TxRow>();
  if (!tx) throw new ApiError(404, 'Purchase not found.');
  const raw = JSON.stringify({
    id: `evt_sandbox_${tx.id}`,
    type: 'checkout.session.completed',
    data: { object: { metadata: { transaction_id: tx.id }, payment_status: 'paid', amount_total: tx.amount_cents, currency: tx.currency } },
  });
  const t = Math.floor(Date.now() / 1000);
  const sig = toHex(await hmac(await sandboxSecret(env), `${t}.${raw}`));
  return paymentWebhook(env, url, new Request(new URL('/api/webhooks/payment', url), {
    method: 'POST', body: raw, headers: { 'stripe-signature': `t=${t},v1=${sig}` },
  }));
}
