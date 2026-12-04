import crypto from 'node:crypto';
import type { Config } from '@netlify/functions';
import { getFirebaseAdmin } from '../lib/firebaseAdmin';

const ALLOWED_NATIVE_ORIGINS = new Set([
  'https://localhost',
  'capacitor://localhost',
  'http://localhost',
]);

function buildNativeCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  if (!ALLOWED_NATIVE_ORIGINS.has(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

function generateQrToken(length = 24): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789abcdefghjkmnpqrstuvwxyz';
  return Array.from(crypto.randomBytes(length), (b) => chars[b % chars.length]).join('');
}

interface ManageStaffBody {
  action?: 'create' | 'update' | 'delete' | 'reset_password' | 'set_active';
  uid?: string;
  name?: string;
  email?: string;
  phone?: string;
  role?: 'super_admin' | 'bendahara' | 'penagih';
  password?: string;
  active?: boolean;
}

export default async (req: Request): Promise<Response> => {
  const corsHeaders = buildNativeCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('authorization') || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      return Response.json(
        { error: 'Sesi Super Admin tidak valid. Silakan login ulang.' },
        { status: 401, headers: corsHeaders }
      );
    }

    const { auth, db } = getFirebaseAdmin();
    const decoded = await auth.verifyIdToken(idToken);
    const callerSnap = await db.collection('users').doc(decoded.uid).get();
    const caller = callerSnap.data() as { role?: string; active?: boolean } | undefined;

    if (!callerSnap.exists || caller?.role !== 'super_admin' || caller?.active === false) {
      return Response.json(
        { error: 'Akses ditolak. Hanya Super Admin aktif yang dapat mengelola akun pengurus.' },
        { status: 403, headers: corsHeaders }
      );
    }

    const body = (await req.json()) as ManageStaffBody;
    const action = body.action || 'create';

    if (action === 'create') {
      const name = body.name?.trim() || '';
      const email = body.email?.trim().toLowerCase() || '';
      const phone = body.phone?.trim() || '';
      const role = body.role;
      const password = body.password || '';

      if (!name || !email) {
        return Response.json(
          { error: 'Nama lengkap dan email wajib diisi.' },
          { status: 400, headers: corsHeaders }
        );
      }
      if (!role || !['super_admin', 'bendahara', 'penagih'].includes(role)) {
        return Response.json(
          { error: 'Hak akses (role) tidak valid.' },
          { status: 400, headers: corsHeaders }
        );
      }
      if (password.length < 6) {
        return Response.json(
          { error: 'Password minimal harus 6 karakter.' },
          { status: 400, headers: corsHeaders }
        );
      }

      // Buat akun di Firebase Authentication (email + password)
      let authUid: string;
      try {
        const createdAuth = await auth.createUser({
          email,
          password,
          displayName: name,
          disabled: false,
        });
        authUid = createdAuth.uid;
      } catch (authErr) {
        const code = (authErr as { code?: string })?.code || '';
        if (code === 'auth/email-already-exists') {
          return Response.json(
            { error: `Email ${email} sudah terdaftar di Firebase Authentication.` },
            { status: 409, headers: corsHeaders }
          );
        }
        throw authErr;
      }

      const now = new Date().toISOString();
      const newStaff = {
        uid: authUid,
        name,
        email,
        phone,
        role,
        qrToken: generateQrToken(24),
        active: true,
        fcmTokens: [] as string[],
        createdAt: now,
      };

      await db.collection('users').doc(authUid).set(newStaff);
      return Response.json({ staff: newStaff }, { status: 201, headers: corsHeaders });
    }

    if (action === 'update') {
      const uid = body.uid?.trim() || '';
      const name = body.name?.trim() || '';
      const email = body.email?.trim().toLowerCase() || '';
      const phone = body.phone?.trim() || '';
      const role = body.role;

      if (!uid || !name || !email) {
        return Response.json(
          { error: 'UID, nama lengkap, dan email wajib diisi.' },
          { status: 400, headers: corsHeaders }
        );
      }
      if (!role || !['super_admin', 'bendahara', 'penagih'].includes(role)) {
        return Response.json(
          { error: 'Hak akses (role) tidak valid.' },
          { status: 400, headers: corsHeaders }
        );
      }
      if (uid === decoded.uid && role !== 'super_admin') {
        return Response.json(
          { error: 'Anda tidak dapat menurunkan role Super Admin milik akun sendiri.' },
          { status: 400, headers: corsHeaders }
        );
      }

      const staffRef = db.collection('users').doc(uid);
      const staffSnap = await staffRef.get();
      if (!staffSnap.exists) {
        return Response.json(
          { error: 'Data pengurus tidak ditemukan.' },
          { status: 404, headers: corsHeaders }
        );
      }

      try {
        await auth.updateUser(uid, { email, displayName: name });
      } catch (authErr) {
        const code = (authErr as { code?: string })?.code || '';
        if (code === 'auth/email-already-exists') {
          return Response.json(
            { error: `Email ${email} sudah digunakan oleh akun lain.` },
            { status: 409, headers: corsHeaders }
          );
        }
        if (code !== 'auth/user-not-found') {
          throw authErr;
        }
      }

      await staffRef.update({ name, email, phone, role });
      const updatedSnap = await staffRef.get();
      return Response.json(
        { staff: { uid, ...(updatedSnap.data() || {}) } },
        { headers: corsHeaders }
      );
    }

    if (action === 'delete') {
      const uid = body.uid?.trim() || '';
      if (!uid) {
        return Response.json({ error: 'UID pengurus tidak valid.' }, { status: 400, headers: corsHeaders });
      }
      if (uid === decoded.uid) {
        return Response.json(
          { error: 'Anda tidak dapat menghapus akun Super Admin yang sedang digunakan.' },
          { status: 400, headers: corsHeaders }
        );
      }

      try {
        await auth.deleteUser(uid);
      } catch (authErr) {
        const code = (authErr as { code?: string })?.code || '';
        if (code !== 'auth/user-not-found') {
          throw authErr;
        }
      }

      await db.collection('users').doc(uid).delete();
      return Response.json({ ok: true }, { headers: corsHeaders });
    }

    if (action === 'reset_password') {
      const uid = body.uid?.trim() || '';
      const password = body.password || '';
      if (!uid) {
        return Response.json({ error: 'UID pengurus tidak valid.' }, { status: 400, headers: corsHeaders });
      }
      if (password.length < 6) {
        return Response.json(
          { error: 'Password baru minimal harus 6 karakter.' },
          { status: 400, headers: corsHeaders }
        );
      }

      const staffSnap = await db.collection('users').doc(uid).get();
      if (!staffSnap.exists) {
        return Response.json({ error: 'Data pengurus tidak ditemukan.' }, { status: 404, headers: corsHeaders });
      }
      const staffData = staffSnap.data() as { email?: string; name?: string; active?: boolean };

      try {
        await auth.updateUser(uid, { password });
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        // Jika pengurus dibuat sebelum fitur ini ada (belum punya akun Firebase Auth), buatkan langsung dengan UID sama
        if (code === 'auth/user-not-found' && staffData.email) {
          await auth.createUser({
            uid,
            email: staffData.email,
            password,
            displayName: staffData.name || 'Pengurus',
            disabled: staffData.active === false,
          });
        } else {
          throw err;
        }
      }

      return Response.json({ ok: true }, { headers: corsHeaders });
    }

    if (action === 'set_active') {
      const uid = body.uid?.trim() || '';
      const active = Boolean(body.active);
      if (!uid) {
        return Response.json({ error: 'UID pengurus tidak valid.' }, { status: 400, headers: corsHeaders });
      }
      await db.collection('users').doc(uid).update({ active });
      try {
        await auth.updateUser(uid, { disabled: !active });
        if (!active) {
          await auth.revokeRefreshTokens(uid);
        }
      } catch {
        // Abaikan jika user belum terdaftar di Firebase Auth
      }
      return Response.json({ ok: true, active }, { headers: corsHeaders });
    }

    return Response.json({ error: 'Aksi tidak dikenali.' }, { status: 400, headers: corsHeaders });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memproses akun pengurus.';
    return Response.json({ error: message }, { status: 500, headers: corsHeaders });
  }
};

export const config: Config = {
  path: '/api/manage-staff',
  method: ['POST', 'OPTIONS'],
};
