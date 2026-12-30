import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Authoritative server-side NGN pricing catalog (amounts in Naira).
// Never trust prices or durations sent by the client.
const PLAN_CATALOG: Record<string, { name: string; amountNgn: number; durationDays: number; type: string }> = {
  premium_monthly: { name: 'NSGB Premium Monthly', amountNgn: 2000, durationDays: 30, type: 'subscription' },
  vip_monthly: { name: 'NSGB VIP Monthly', amountNgn: 5000, durationDays: 30, type: 'subscription' },
  profile_featured_7d: { name: 'Featured Singles Profile (7 Days)', amountNgn: 1500, durationDays: 7, type: 'boost' },
  boost_24h: { name: 'Profile Boost (24 Hours)', amountNgn: 500, durationDays: 1, type: 'boost' },
  boost_72h: { name: 'Profile Boost (72 Hours)', amountNgn: 1200, durationDays: 3, type: 'boost' },
  boost_7d: { name: 'Profile Boost (7 Days)', amountNgn: 2500, durationDays: 7, type: 'boost' },
  market_featured_7d: { name: 'Featured Market Listing (7 Days)', amountNgn: 2500, durationDays: 7, type: 'ad' },
  market_featured_30d: { name: 'Featured Market Listing (30 Days)', amountNgn: 7500, durationDays: 30, type: 'ad' },
  agent_premium_monthly: { name: 'Premium Agent Subscription (Monthly)', amountNgn: 5000, durationDays: 30, type: 'subscription' },
  agent_featured_14d: { name: 'Featured Agent Advertisement (14 Days)', amountNgn: 10000, durationDays: 14, type: 'ad' },
  gift_coffee: { name: 'Virtual Coffee Gift', amountNgn: 300, durationDays: 0, type: 'gift' },
  gift_crown: { name: 'Virtual Gold Crown Gift', amountNgn: 1000, durationDays: 0, type: 'gift' },
  gift_trophy: { name: 'Virtual Champion Trophy Gift', amountNgn: 2500, durationDays: 0, type: 'gift' },
  ad_basic_7d: { name: 'Sponsored Campaign (7 Days)', amountNgn: 15000, durationDays: 7, type: 'ad' },
  ad_standard_14d: { name: 'Sponsored Campaign (14 Days)', amountNgn: 25000, durationDays: 14, type: 'ad' },
  ad_featured_30d: { name: 'Featured Campaign (30 Days)', amountNgn: 50000, durationDays: 30, type: 'ad' },
};

// Track processed references in memory to prevent duplicate replay within a process lifecycle.
// In production, persist idempotency keys in a Supabase PostgreSQL transaction.
const processedReferences = new Set<string>();

const initPaymentSchema = z.object({
  planId: z.string().min(1).max(64),
  email: z.string().email().max(254),
  userId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  provider: z.enum(['paystack', 'flutterwave']).default('paystack'),
  callbackUrl: z.string().url().max(500).optional(),
  metadata: z
    .object({
      targetUid: z.string().max(128).optional(),
      campaignId: z.string().max(128).optional(),
    })
    .optional(),
});

const referenceParamSchema = z.string().min(6).max(128).regex(/^[a-zA-Z0-9_-]+$/);

function safeCompareHex(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function isAllowedCallbackUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const appUrl = process.env.APP_URL;
    if (appUrl) {
      const expected = new URL(appUrl);
      return parsed.origin === expected.origin;
    }
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname.endsWith('.run.app') ||
      parsed.hostname.endsWith('.netlify.app')
    );
  } catch {
    return false;
  }
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Basic security headers for every response (iframe-compatible)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Raw body parser specifically for Paystack webhook HMAC verification
  app.post('/api/payments/webhook/paystack', express.raw({ type: 'application/json', limit: '256kb' }), (req, res) => {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) {
      return res.status(503).json({ error: 'Paystack webhook secret is not configured.' });
    }
    const signature = req.header('x-paystack-signature') || '';
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    const computed = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');

    if (!signature || !safeCompareHex(computed, signature)) {
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    let payload: { event?: string; data?: { reference?: string; status?: string; amount?: number; currency?: string } };
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'Invalid JSON payload.' });
    }

    const reference = payload?.data?.reference;
    if (payload.event === 'charge.success' && typeof reference === 'string' && payload.data?.currency === 'NGN') {
      if (processedReferences.has(reference)) {
        return res.status(200).json({ received: true, duplicate: true });
      }
      processedReferences.add(reference);
      return res.status(200).json({ received: true, reference, status: 'verified' });
    }

    return res.status(200).json({ received: true, ignored: true });
  });

  // Raw body parser for Flutterwave webhook verification
  app.post('/api/payments/webhook/flutterwave', express.json({ limit: '256kb' }), (req, res) => {
    const expectedHash = process.env.FLUTTERWAVE_WEBHOOK_HASH;
    if (!expectedHash) {
      return res.status(503).json({ error: 'Flutterwave webhook hash is not configured.' });
    }
    const providedHash = req.header('verif-hash') || '';
    if (!providedHash || !safeCompareHex(providedHash, expectedHash)) {
      return res.status(401).json({ error: 'Invalid Flutterwave webhook hash.' });
    }
    const reference = typeof req.body?.data?.tx_ref === 'string' ? req.body.data.tx_ref : null;
    if (reference) {
      processedReferences.add(reference);
    }
    return res.status(200).json({ received: true });
  });

  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'nigeria-single-girls-and-boys-api', timestamp: new Date().toISOString() });
  });

  // Safe boolean status flags only (no secrets exposed)
  app.get('/api/config/status', (_req, res) => {
    res.json({
      paystackConfigured: Boolean(process.env.PAYSTACK_SECRET_KEY && process.env.PAYSTACK_SECRET_KEY.trim().length > 0),
      flutterwaveConfigured: Boolean(process.env.FLUTTERWAVE_SECRET_KEY && process.env.FLUTTERWAVE_SECRET_KEY.trim().length > 0),
      catalog: Object.entries(PLAN_CATALOG).map(([id, item]) => ({ id, ...item })),
    });
  });

  // Initialize a verified server-side payment session (Paystack)
  app.post('/api/payments/initialize', async (req, res) => {
    const parsed = initPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid payment request payload.', issues: parsed.error.issues });
    }

    const { planId, email, userId, provider, callbackUrl, metadata } = parsed.data;
    const plan = PLAN_CATALOG[planId];
    if (!plan) {
      return res.status(404).json({ error: 'Requested plan or item does not exist.' });
    }

    if (callbackUrl && !isAllowedCallbackUrl(callbackUrl)) {
      return res.status(400).json({ error: 'Invalid callback URL origin.' });
    }

    const reference = `NGC_${provider.toUpperCase()}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    if (provider === 'paystack') {
      const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
      if (!secretKey) {
        return res.status(503).json({
          configured: false,
          provider: 'paystack',
          message:
            'Paystack live/test secret key is not configured on the server yet. Add PAYSTACK_SECRET_KEY to your environment Secrets to enable verified NGN checkout.',
        });
      }

      try {
        const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email,
            amount: plan.amountNgn * 100, // Kobo
            currency: 'NGN',
            reference,
            callback_url: callbackUrl || process.env.APP_URL || undefined,
            metadata: {
              userId,
              planId,
              planType: plan.type,
              durationDays: plan.durationDays,
              ...(metadata || {}),
            },
          }),
        });

        const data = (await paystackRes.json()) as {
          status?: boolean;
          message?: string;
          data?: { authorization_url?: string; access_code?: string; reference?: string };
        };

        if (!paystackRes.ok || !data.status || !data.data?.authorization_url) {
          return res.status(502).json({
            error: data.message || 'Paystack rejected payment initialization.',
          });
        }

        return res.json({
          configured: true,
          provider: 'paystack',
          reference: data.data.reference || reference,
          authorizationUrl: data.data.authorization_url,
          amountNgn: plan.amountNgn,
          planName: plan.name,
        });
      } catch {
        return res.status(502).json({ error: 'Unable to reach Paystack verification servers.' });
      }
    }

    // Flutterwave initialization
    const flwSecret = process.env.FLUTTERWAVE_SECRET_KEY?.trim();
    if (!flwSecret) {
      return res.status(503).json({
        configured: false,
        provider: 'flutterwave',
        message:
          'Flutterwave secret key is not configured on the server yet. Add FLUTTERWAVE_SECRET_KEY to your environment Secrets to enable Flutterwave checkout.',
      });
    }

    try {
      const flwRes = await fetch('https://api.flutterwave.com/v3/payments', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${flwSecret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tx_ref: reference,
          amount: plan.amountNgn,
          currency: 'NGN',
          redirect_url: callbackUrl || process.env.APP_URL || undefined,
          customer: { email },
          meta: { userId, planId, planType: plan.type, durationDays: plan.durationDays, ...(metadata || {}) },
          customizations: { title: 'NIGERIA SINGLE GIRLS AND BOYS', description: plan.name },
        }),
      });

      const data = (await flwRes.json()) as {
        status?: string;
        message?: string;
        data?: { link?: string };
      };

      if (!flwRes.ok || data.status !== 'success' || !data.data?.link) {
        return res.status(502).json({ error: data.message || 'Flutterwave rejected payment initialization.' });
      }

      return res.json({
        configured: true,
        provider: 'flutterwave',
        reference,
        authorizationUrl: data.data.link,
        amountNgn: plan.amountNgn,
        planName: plan.name,
      });
    } catch {
      return res.status(502).json({ error: 'Unable to reach Flutterwave servers.' });
    }
  });

  // Server-side transaction verification endpoint (never trust client success!)
  app.get('/api/payments/verify/:reference', async (req, res) => {
    const parsedRef = referenceParamSchema.safeParse(req.params.reference);
    if (!parsedRef.success) {
      return res.status(400).json({ error: 'Invalid transaction reference format.' });
    }
    const reference = parsedRef.data;

    if (processedReferences.has(reference)) {
      return res.status(409).json({ error: 'This transaction reference has already been verified and processed.' });
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    if (!secretKey) {
      return res.status(503).json({
        verified: false,
        configured: false,
        message: 'Server payment verification key (PAYSTACK_SECRET_KEY) is not configured.',
      });
    }

    try {
      const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
        headers: {
          Authorization: `Bearer ${secretKey}`,
        },
      });
      const result = (await verifyRes.json()) as {
        status?: boolean;
        message?: string;
        data?: {
          status?: string;
          amount?: number;
          currency?: string;
          reference?: string;
          metadata?: { planId?: string; userId?: string };
        };
      };

      if (!verifyRes.ok || !result.status || result.data?.status !== 'success') {
        return res.status(400).json({
          verified: false,
          message: result.message || 'Payment has not succeeded on Paystack.',
        });
      }

      const planId = result.data.metadata?.planId;
      const plan = typeof planId === 'string' ? PLAN_CATALOG[planId] : undefined;
      if (!plan) {
        return res.status(400).json({ verified: false, message: 'Unknown plan metadata in verified transaction.' });
      }

      if (result.data.currency !== 'NGN' || result.data.amount !== plan.amountNgn * 100) {
        return res.status(400).json({
          verified: false,
          message: 'Transaction amount or currency mismatch detected.',
        });
      }

      processedReferences.add(reference);
      return res.json({
        verified: true,
        reference,
        planId,
        amountNgn: plan.amountNgn,
        durationDays: plan.durationDays,
        provider: 'paystack',
      });
    } catch {
      return res.status(502).json({ verified: false, error: 'Failed to verify payment with Paystack.' });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NIGERIA SINGLE GIRLS AND BOYS server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
