import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

export * from 'firebase/firestore';
export const firebaseConfig = { projectId: 'demo-quote-planning' };
export const app = initializeApp(firebaseConfig);
export const auth = { currentUser: null };
export const db = getFirestore(app);
const port = Number(new URL(import.meta.url).searchParams.get('port'));
connectFirestoreEmulator(db, '127.0.0.1', port, { mockUserToken: { sub: 'playwright-quote-user' } });
