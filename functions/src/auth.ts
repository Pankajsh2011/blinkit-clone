import * as admin from 'firebase-admin';
import * as functions from 'firebase-functions';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

export const onUserCreated = functions.auth.user().onCreate(async (user) => {
    const db = admin.firestore();
    const displayName = user.displayName || '';
    const [name, roleStr] = displayName.split('|');
    const role = roleStr && ['admin', 'delivery_partner'].includes(roleStr) ? roleStr : 'customer';

    await admin.auth().setCustomUserClaims(user.uid, { role });

    await db.collection('users').doc(user.uid).set({
        name: name || user.email?.split('@')[0] || 'User',
        phone: user.phoneNumber || null,
        email: user.email || null,
        role: role,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
});

export const setUserRole = onCall(async (request) => {
    if (!request.auth || request.auth.token.role !== 'admin') {
        throw new HttpsError('permission-denied', 'Only admins can set user roles.');
    }
    const { uid, role } = request.data;
    if (!uid || !role || !['customer', 'admin', 'delivery_partner'].includes(role)) {
        throw new HttpsError('invalid-argument', 'Invalid uid or role.');
    }

    await admin.auth().setCustomUserClaims(uid, { role });
    await admin.firestore().collection('users').doc(uid).update({ role });
    
    return { success: true };
});

export const deleteUserAccount = onCall(async (request) => {
    const { uid } = request.data || {};
    if (!uid) {
        throw new HttpsError('invalid-argument', 'UID is required.');
    }
    try {
        await admin.auth().deleteUser(uid);
        await admin.firestore().collection('users').doc(uid).delete().catch(() => {});
        return { success: true };
    } catch (error: any) {
        if (error.code === 'auth/user-not-found') {
            return { success: true, message: 'User not found in Auth' };
        }
        throw new HttpsError('internal', error.message);
    }
});

export const onUserDocDeleted = functions.firestore
    .document('users/{userId}')
    .onDelete(async (snap, context) => {
        const userId = context.params.userId;
        try {
            await admin.auth().deleteUser(userId);
            console.log(`Successfully deleted auth user: ${userId}`);
        } catch (error: any) {
            if (error.code !== 'auth/user-not-found') {
                console.error(`Error deleting auth user ${userId}:`, error);
            }
        }
    });

