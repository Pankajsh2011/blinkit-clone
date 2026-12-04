import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { encodeGeohash } from './utils/geohash';

const db = admin.firestore();

export const registerPartner = onCall(async (request) => {
    if (!request.auth || request.auth.token.role !== 'delivery_partner') {
        throw new HttpsError('permission-denied', 'Only delivery partners can register.');
    }

    const { name, phone, vehicleType } = request.data;
    if (!name || !phone || !vehicleType) {
        throw new HttpsError('invalid-argument', 'Missing registration fields.');
    }

    await db.collection('deliveryPartners').doc(request.auth.uid).set({
        name,
        phone,
        vehicleType,
        status: 'OFFLINE',
        lat: 0,
        lng: 0,
        geohash: encodeGeohash(0, 0),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    return { success: true };
});

export const updatePartnerLocation = onCall(async (request) => {
    if (!request.auth || request.auth.token.role !== 'delivery_partner') {
        throw new HttpsError('permission-denied', 'Only delivery partners can update location.');
    }

    const { lat, lng } = request.data;
    if (typeof lat !== 'number' || typeof lng !== 'number') {
        throw new HttpsError('invalid-argument', 'Valid lat and lng required.');
    }

    const partnerRef = db.collection('deliveryPartners').doc(request.auth.uid);
    const partnerDoc = await partnerRef.get();
    
    if (partnerDoc.exists) {
        const data = partnerDoc.data();
        if (data?.updatedAt) {
            const lastUpdate = data.updatedAt.toDate().getTime();
            const now = Date.now();
            if (now - lastUpdate < 3000) {
                throw new HttpsError('resource-exhausted', 'Location updates throttled. Please wait 3 seconds.');
            }
        }
    }

    const geohash = encodeGeohash(lat, lng);
    await partnerRef.update({
        lat,
        lng,
        geohash,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    return { success: true };
});

export const updatePartnerStatus = onCall(async (request) => {
    if (!request.auth || request.auth.token.role !== 'delivery_partner') {
        throw new HttpsError('permission-denied', 'Only delivery partners can update status.');
    }

    const { status } = request.data;
    if (!['AVAILABLE', 'OFFLINE'].includes(status)) {
        throw new HttpsError('invalid-argument', 'Invalid status.');
    }

    await db.collection('deliveryPartners').doc(request.auth.uid).update({
        status,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    return { success: true };
});

export const completeDelivery = onCall(async (request) => {
    if (!request.auth || request.auth.token.role !== 'delivery_partner') {
        throw new HttpsError('permission-denied', 'Only delivery partners can complete deliveries.');
    }

    const { orderId } = request.data;
    if (!orderId) {
        throw new HttpsError('invalid-argument', 'Missing orderId.');
    }

    const partnerId = request.auth.uid;
    
    await db.runTransaction(async (t) => {
        const orderRef = db.collection('orders').doc(orderId);
        const orderDoc = await t.get(orderRef);
        
        if (!orderDoc.exists) {
            throw new HttpsError('not-found', 'Order not found.');
        }
        
        const orderData = orderDoc.data();
        if (orderData?.deliveryPartnerId !== partnerId) {
            throw new HttpsError('permission-denied', 'You are not assigned to this order.');
        }
        if (orderData?.status !== 'OUT_FOR_DELIVERY' && orderData?.status !== 'ASSIGNED') {
            throw new HttpsError('failed-precondition', 'Order must be out for delivery or assigned to complete.');
        }

        const assignmentsSnapshot = await db.collection('assignments')
            .where('orderId', '==', orderId)
            .where('partnerId', '==', partnerId)
            .get();

        t.update(orderRef, {
            status: 'DELIVERED',
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        t.update(db.collection('deliveryPartners').doc(partnerId), {
            status: 'AVAILABLE',
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        if (!assignmentsSnapshot.empty) {
            t.update(assignmentsSnapshot.docs[0].ref, {
                deliveredAt: admin.firestore.FieldValue.serverTimestamp()
            });
        }
    });

    return { success: true };
});
