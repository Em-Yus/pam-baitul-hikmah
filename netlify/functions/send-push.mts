import type { Config } from '@netlify/functions';
import { getFirebaseAdmin } from '../lib/firebaseAdmin';

interface PushRequestBody {
  tokens?: string[];
  title?: string;
  body?: string;
  data?: Record<string, string>;
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }

  try {
    const payload = (await req.json()) as PushRequestBody;
    const tokens = (payload.tokens || []).filter((t) => typeof t === 'string' && t.trim().length > 0);
    if (tokens.length === 0) {
      return Response.json({ sent: 0, message: 'Tidak ada token perangkat tujuan.' });
    }

    const { messaging } = getFirebaseAdmin();
    const response = await messaging.sendEachForMulticast({
      tokens: Array.from(new Set(tokens)),
      notification: {
        title: payload.title || 'PAM Air Satelit Musholla Baitul Hikmah',
        body: payload.body || 'Ada pembaruan tagihan atau pembayaran.',
      },
      data: payload.data || {},
      android: {
        priority: 'high',
        notification: {
          channelId: 'default',
          color: '#10b981',
        },
      },
    });

    return Response.json({
      sent: response.successCount,
      failed: response.failureCount,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengirim notifikasi push.';
    return Response.json({ error: message }, { status: 500 });
  }
};

export const config: Config = {
  path: '/api/send-push',
  method: ['POST'],
};
