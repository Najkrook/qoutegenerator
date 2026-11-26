const user = { uid: 'playwright-quote-user', email: 'quote-test@example.invalid' };

export function onAuthChange(callback) {
    let active = true;
    queueMicrotask(() => {
        if (active) callback(user);
    });
    return () => { active = false; };
}

function unsupported() {
    throw new Error('This browser test does not use real authentication.');
}

export const login = unsupported;
export const logout = unsupported;
export const createRetailerAuthUser = unsupported;
export const currentUser = () => user;
