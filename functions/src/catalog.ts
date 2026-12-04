import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { haversine } from './utils/haversine';
import { encodeGeohash } from './utils/geohash';

export const getNearestStore = onCall(async (request) => {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'User must be authenticated.');
    }
    const { lat, lng } = request.data;
    if (typeof lat !== 'number' || typeof lng !== 'number') {
        throw new HttpsError('invalid-argument', 'Valid lat and lng are required.');
    }

    const db = admin.firestore();
    const storesSnapshot = await db.collection('darkStores').where('isActive', '==', true).get();
    
    let nearestStore = null;
    let minDistance = Infinity;

    storesSnapshot.forEach(doc => {
        const store = doc.data();
        const dist = haversine(lat, lng, store.lat, store.lng);
        if (dist <= store.serviceRadiusKm && dist < minDistance) {
            minDistance = dist;
            nearestStore = { id: doc.id, ...store, distance: minDistance };
        }
    });

    if (!nearestStore) {
        throw new HttpsError('not-found', 'No service available in this area.');
    }

    return nearestStore;
});

export const createDarkStore = onCall(async (request) => {
    if (!request.auth || request.auth.token.role !== 'admin') {
        throw new HttpsError('permission-denied', 'Only admins can create dark stores.');
    }

    const { name, lat, lng, address, serviceRadiusKm } = request.data;
    if (!name || typeof lat !== 'number' || typeof lng !== 'number' || !address || typeof serviceRadiusKm !== 'number') {
        throw new HttpsError('invalid-argument', 'Missing required dark store fields.');
    }

    const geohash = encodeGeohash(lat, lng);
    const db = admin.firestore();
    
    const storeRef = await db.collection('darkStores').add({
        name,
        lat,
        lng,
        address,
        isActive: true,
        serviceRadiusKm,
        geohash,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    return { id: storeRef.id, success: true };
});
