import type { Config } from '@netlify/functions';
import { getFirebaseAdmin } from '../lib/firebaseAdmin';

interface QrLoginBody {
  qrToken?: string;
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }

  try {
    const body = (await req.json()) as QrLoginBody;
    const qrToken = body.qrToken?.trim();
    if (!qrToken || qrToken.length < 10) {
      return Response.json({ error: 'Token QR tidak valid.' }, { status: 400 });
    }

    const { auth, db } = getFirebaseAdmin();
    const snap = await db
      .collection('users')
      .where('qrToken', '==', qrToken)
      .where('active', '==', true)
      .limit(1)
      .get();

    if (snap.empty) {
      return Response.json(
        { error: 'QR Kartu Pengurus tidak terdaftar, tidak aktif, atau sudah dicabut.' },
        { status: 401 }
      );
    }

    const docSnap = snap.docs[0];
    const staff = docSnap.data() as {
      name: string;
      email: string;
      role: string;
      qrToken: string;
    };

    const customToken = await auth.createCustomToken(docSnap.id, {
      role: staff.role,
    });

    return Response.json({
      customToken,
      user: {
        uid: docSnap.id,
        name: staff.name,
        email: staff.email,
        role: staff.role,
        qrToken: staff.qrToken,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memverifikasi QR Kartu Pengurus.';
    return Response.json({ error: message }, { status: 500 });
  }
};

export const config: Config = {
  path: '/api/qr-login',
  method: ['POST'],
};
