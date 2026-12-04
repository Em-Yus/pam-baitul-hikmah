import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

let cachedApp: App | null = null;

export function getFirebaseAdmin() {
  if (!cachedApp) {
    const existing = getApps();
    if (existing.length > 0) {
      cachedApp = existing[0];
    } else {
      const projectId = Netlify.env.get('FIREBASE_PROJECT_ID');
      const clientEmail = Netlify.env.get('FIREBASE_CLIENT_EMAIL');
      const rawPrivateKey = Netlify.env.get('FIREBASE_PRIVATE_KEY');

      if (!projectId || !clientEmail || !rawPrivateKey) {
        throw new Error(
          'Environment variable FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, dan FIREBASE_PRIVATE_KEY belum diatur di Netlify.'
        );
      }

      const privateKey = rawPrivateKey.replace(/\\n/g, '\n');
      cachedApp = initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
      });
    }
  }

  return {
    app: cachedApp,
    auth: getAuth(cachedApp),
    db: getFirestore(cachedApp),
    messaging: getMessaging(cachedApp),
  };
}
