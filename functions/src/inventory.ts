import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

export const upsertStock = onCall(async (request) => {
    if (!request.auth || request.auth.token.role !== 'admin') {
        throw new HttpsError('permission-denied', 'Only admins can update stock.');
    }

    const { darkStoreId, productId, quantity, reorderThreshold } = request.data;
    if (!darkStoreId || !productId || typeof quantity !== 'number') {
        throw new HttpsError('invalid-argument', 'Missing required stock fields.');
    }

    const db = admin.firestore();
    const stockId = `${darkStoreId}_${productId}`;
    
    await db.collection('stock').doc(stockId).set({
        darkStoreId,
        productId,
        quantity,
        reorderThreshold: reorderThreshold || 10,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    return { success: true };
});
