import crypto from 'crypto';

export interface IntegrationStatus {
  gemini: { configured: boolean; label: string; note: string };
  razorpay: { configured: boolean; keyIdPublic: string | null; label: string; note: string };
  whatsapp: { configured: boolean; label: string; note: string };
  otp: { configured: boolean; provider: string | null; label: string; note: string };
  firebaseAuth: { configured: boolean; label: string; note: string };
  supabaseExport: { configured: boolean; label: string; note: string };
}

export function getIntegrationStatus(): IntegrationStatus {
  const geminiReady = Boolean(process.env['GEMINI_API_KEY']?.trim());
  const rzpKeyId = process.env['RAZORPAY_KEY_ID']?.trim() || '';
  const rzpSecret = process.env['RAZORPAY_KEY_SECRET']?.trim() || '';
  const razorpayReady = Boolean(rzpKeyId && rzpSecret);
  const waToken = process.env['WHATSAPP_ACCESS_TOKEN']?.trim() || '';
  const waPhoneId = process.env['WHATSAPP_PHONE_NUMBER_ID']?.trim() || '';
  const whatsappReady = Boolean(waToken && waPhoneId);
  const otpKey = process.env['OTP_PROVIDER_API_KEY']?.trim() || '';
  const otpProvider = process.env['OTP_PROVIDER_NAME']?.trim() || null;
  const supabaseReady = Boolean(
    process.env['SUPABASE_URL']?.trim() && process.env['SUPABASE_ANON_KEY']?.trim(),
  );

  return {
    gemini: {
      configured: geminiReady,
      label: geminiReady ? 'Ready' : 'Not configured',
      note: geminiReady
        ? 'Server-side AI Property Assistant is connected to live published inventory.'
        : 'Set GEMINI_API_KEY in server environment secrets to activate AI inventory search.',
    },
    razorpay: {
      configured: razorpayReady,
      keyIdPublic: razorpayReady ? rzpKeyId : null,
      label: razorpayReady ? 'Configured' : 'Setup required',
      note: razorpayReady
        ? 'Orders are created server-side and verified with HMAC-SHA256 signatures.'
        : 'Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (plus RAZORPAY_WEBHOOK_SECRET) in server environment to accept live payments.',
    },
    whatsapp: {
      configured: whatsappReady,
      label: whatsappReady ? 'Connected' : 'Setup required',
      note: whatsappReady
        ? 'Meta WhatsApp Business Cloud API is ready for template dispatch.'
        : 'Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID to enable automated WhatsApp API sending. Direct wa.me links remain available.',
    },
    otp: {
      configured: Boolean(otpKey),
      provider: otpProvider,
      label: otpKey ? 'Connected' : 'Setup required',
      note: otpKey
        ? `SMS OTP gateway (${otpProvider || 'configured provider'}) is ready.`
        : 'Enable Phone Auth in Firebase Console or supply OTP_PROVIDER_NAME, OTP_PROVIDER_API_KEY, and OTP_PROVIDER_SENDER_ID.',
    },
    firebaseAuth: {
      configured: true,
      label: 'Email & Google Ready',
      note: 'Built-in Email/Password auth (managed PostgreSQL + scrypt) and Google Sign-In are active with no extra setup required.',
    },
    supabaseExport: {
      configured: supabaseReady,
      label: supabaseReady ? 'Linked' : 'Optional',
      note: supabaseReady
        ? 'External Supabase environment credentials detected.'
        : 'Optional: live app runs on managed PostgreSQL. Portable Supabase SQL & RLS policies remain ready under supabase/migrations/.',
    },
  };
}

export async function createRazorpayOrder(params: {
  amountInr: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{ id: string; amount: number; currency: string; status: string }> {
  const keyId = process.env['RAZORPAY_KEY_ID']?.trim();
  const keySecret = process.env['RAZORPAY_KEY_SECRET']?.trim();
  if (!keyId || !keySecret) {
    throw new Error('RAZORPAY_NOT_CONFIGURED');
  }

  const amountPaise = Math.round(params.amountInr * 100);
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: params.receipt,
      notes: params.notes ?? {},
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error('Razorpay order creation failed:', response.status, errText);
    throw new Error('Payment gateway could not create order. Please try again.');
  }

  return (await response.json()) as { id: string; amount: number; currency: string; status: string };
}

export function verifyRazorpaySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const keySecret = process.env['RAZORPAY_KEY_SECRET']?.trim();
  if (!keySecret) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(params.signature, 'utf8'));
  } catch {
    return false;
  }
}

export function verifyRazorpayWebhookSignature(rawBody: string, signatureHeader: string): boolean {
  const webhookSecret = process.env['RAZORPAY_WEBHOOK_SECRET']?.trim();
  if (!webhookSecret || !signatureHeader) return false;
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, 'utf8'),
      Buffer.from(signatureHeader, 'utf8'),
    );
  } catch {
    return false;
  }
}

export async function dispatchWhatsAppTemplate(params: {
  toPhone: string;
  messageBody: string;
}): Promise<{ sent: boolean; status: string; providerId?: string }> {
  const token = process.env['WHATSAPP_ACCESS_TOKEN']?.trim();
  const phoneId = process.env['WHATSAPP_PHONE_NUMBER_ID']?.trim();
  const apiVersion = process.env['WHATSAPP_API_VERSION']?.trim() || 'v21.0';
  if (!token || !phoneId) {
    return {
      sent: false,
      status: 'integration_not_configured',
    };
  }

  const sanitizedPhone = params.toPhone.replace(/[^0-9]/g, '');
  const resp = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: sanitizedPhone,
      type: 'text',
      text: { body: params.messageBody },
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    console.error('WhatsApp API send error:', resp.status, errText);
    return { sent: false, status: 'gateway_error' };
  }

  const json = (await resp.json()) as { messages?: Array<{ id?: string }> };
  return {
    sent: true,
    status: 'sent',
    providerId: json.messages?.[0]?.id,
  };
}
