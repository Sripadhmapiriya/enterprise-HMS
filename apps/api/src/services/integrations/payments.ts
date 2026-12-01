import crypto from 'crypto';

export interface CreateOrderRequest {
  tenantId: string;
  invoiceId: string;
  amount: number;
  currency: string;
  patientEmail?: string;
  patientPhone?: string;
}

export interface VerifyPaymentRequest {
  orderId: string;
  paymentId: string;
  signature: string;
}

export interface IPaymentGateway {
  createOrder(data: CreateOrderRequest): Promise<{ orderId: string; amount: number; currency: string; gateway: string }>;
  verifyPayment(data: VerifyPaymentRequest): Promise<{ verified: boolean; transactionId: string; status: string }>;
  isSimulator(): boolean;
}

export function areSimulatorsEnabled(): boolean {
  return process.env.NODE_ENV !== 'production' && (process.env.DEV_SIMULATORS ?? 'true') === 'true';
}

export class PaymentGatewaySimulator implements IPaymentGateway {
  private orders: Map<string, CreateOrderRequest> = new Map();

  isSimulator(): boolean {
    return true;
  }

  async createOrder(data: CreateOrderRequest): Promise<{ orderId: string; amount: number; currency: string; gateway: string }> {
    if (!areSimulatorsEnabled()) {
      throw new Error('Payment gateway simulator is disabled in production or when DEV_SIMULATORS is not true');
    }
    const orderId = 'order_' + crypto.randomBytes(8).toString('hex');
    this.orders.set(orderId, data);

    return {
      orderId,
      amount: data.amount,
      currency: data.currency || 'USD',
      gateway: 'RAZORPAY_STRIPE_SIMULATOR',
    };
  }

  async verifyPayment(data: VerifyPaymentRequest): Promise<{ verified: boolean; transactionId: string; status: string }> {
    if (!areSimulatorsEnabled()) {
      throw new Error('Payment gateway simulator is disabled in production or when DEV_SIMULATORS is not true');
    }
    // In simulator mode, accepts any signature or test string
    const txnId = 'txn_' + (data.paymentId || crypto.randomBytes(8).toString('hex'));

    return {
      verified: true,
      transactionId: txnId,
      status: 'CAPTURED',
    };
  }
}

/**
 * Live Razorpay gateway. Activated automatically when RAZORPAY_KEY_ID and
 * RAZORPAY_KEY_SECRET are set in the environment; otherwise the simulator
 * above is used so the full flow can be demoed without keys.
 */
export class RazorpayGateway implements IPaymentGateway {
  private keyId: string;
  private keySecret: string;

  constructor(keyId: string, keySecret: string) {
    this.keyId = keyId;
    this.keySecret = keySecret;
  }

  isSimulator(): boolean {
    return false;
  }

  async createOrder(data: CreateOrderRequest): Promise<{ orderId: string; amount: number; currency: string; gateway: string }> {
    const currency = data.currency || 'INR';
    const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${auth}`,
      },
      body: JSON.stringify({
        amount: Math.round(data.amount * 100), // Razorpay expects paise
        currency,
        receipt: data.invoiceId.slice(0, 40),
        notes: { tenantId: data.tenantId, invoiceId: data.invoiceId },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Razorpay order creation failed (${res.status}): ${errText.slice(0, 200)}`);
    }

    const order: any = await res.json();
    return {
      orderId: order.id,
      amount: data.amount,
      currency,
      gateway: 'RAZORPAY',
    };
  }

  async verifyPayment(data: VerifyPaymentRequest): Promise<{ verified: boolean; transactionId: string; status: string }> {
    const expected = crypto
      .createHmac('sha256', this.keySecret)
      .update(`${data.orderId}|${data.paymentId}`)
      .digest('hex');
    const expectedBuf = Buffer.from(expected);
    const actualBuf = Buffer.from(data.signature || '');
    const verified =
      expectedBuf.length === actualBuf.length &&
      crypto.timingSafeEqual(expectedBuf, actualBuf);

    return {
      verified,
      transactionId: data.paymentId,
      status: verified ? 'CAPTURED' : 'FAILED',
    };
  }
}

/** Verify a Razorpay webhook signature (X-Razorpay-Signature header). */
export function verifyWebhookSignature(
  rawBody: Buffer | string,
  signature: string,
  secret: string
): boolean {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expected);
  const actualBuf = Buffer.from(signature || '');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

/** Public Razorpay key id (safe to expose to the browser checkout). */
export function getRazorpayKeyId(): string | null {
  return process.env.RAZORPAY_KEY_ID || null;
}

/** Live Razorpay when keys are configured, simulator otherwise. */
export function getPaymentGateway(): IPaymentGateway {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (keyId && keySecret) {
    return new RazorpayGateway(keyId, keySecret);
  }
  return new PaymentGatewaySimulator();
}

export const paymentGateway: IPaymentGateway = getPaymentGateway();
