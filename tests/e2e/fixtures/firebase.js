// The browser test only needs the test user's role. Fail on any other database
// access so an accidental save cannot be mistaken for a successful one.
export const db = {};
export const auth = { currentUser: null };
export const app = {};
export const firebaseConfig = {};

export function doc(_db, ...segments) {
    return { path: segments.join('/') };
}

export async function getDoc(ref) {
    if (ref.path !== 'user_roles/playwright-quote-user') {
        throw new Error(`Unexpected Firebase read: ${ref.path}`);
    }
    return { exists: () => true, data: () => ({ role: 'quote_only' }) };
}

function unsupported() {
    throw new Error('Unexpected Firebase operation in the browser test.');
}

export const setDoc = unsupported;
export const updateDoc = unsupported;
export const increment = unsupported;
export const collection = unsupported;
export const collectionGroup = unsupported;
export const writeBatch = unsupported;
export const query = unsupported;
export const orderBy = unsupported;
export const where = unsupported;
export const limit = unsupported;
export const startAfter = unsupported;
export const getDocs = unsupported;
export const onSnapshot = unsupported;
export const addDoc = unsupported;
export const deleteDoc = unsupported;
export const runTransaction = unsupported;
