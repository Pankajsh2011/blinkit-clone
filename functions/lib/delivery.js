"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.completeDelivery = exports.updatePartnerStatus = exports.updatePartnerLocation = exports.registerPartner = void 0;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const geohash_1 = require("./utils/geohash");
const db = admin.firestore();
exports.registerPartner = (0, https_1.onCall)(async (request) => {
    if (!request.auth || request.auth.token.role !== 'delivery_partner') {
        throw new https_1.HttpsError('permission-denied', 'Only delivery partners can register.');
    }
    const { name, phone, vehicleType } = request.data;
    if (!name || !phone || !vehicleType) {
        throw new https_1.HttpsError('invalid-argument', 'Missing registration fields.');
    }
    await db.collection('deliveryPartners').doc(request.auth.uid).set({
        name,
        phone,
        vehicleType,
        status: 'OFFLINE',
        lat: 0,
        lng: 0,
        geohash: (0, geohash_1.encodeGeohash)(0, 0),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    return { success: true };
});
exports.updatePartnerLocation = (0, https_1.onCall)(async (request) => {
    if (!request.auth || request.auth.token.role !== 'delivery_partner') {
        throw new https_1.HttpsError('permission-denied', 'Only delivery partners can update location.');
    }
    const { lat, lng } = request.data;
    if (typeof lat !== 'number' || typeof lng !== 'number') {
        throw new https_1.HttpsError('invalid-argument', 'Valid lat and lng required.');
    }
    const partnerRef = db.collection('deliveryPartners').doc(request.auth.uid);
    const partnerDoc = await partnerRef.get();
    if (partnerDoc.exists) {
        const data = partnerDoc.data();
        if (data?.updatedAt) {
            const lastUpdate = data.updatedAt.toDate().getTime();
            const now = Date.now();
            if (now - lastUpdate < 3000) {
                throw new https_1.HttpsError('resource-exhausted', 'Location updates throttled. Please wait 3 seconds.');
            }
        }
    }
    const geohash = (0, geohash_1.encodeGeohash)(lat, lng);
    await partnerRef.update({
        lat,
        lng,
        geohash,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    return { success: true };
});
exports.updatePartnerStatus = (0, https_1.onCall)(async (request) => {
    if (!request.auth || request.auth.token.role !== 'delivery_partner') {
        throw new https_1.HttpsError('permission-denied', 'Only delivery partners can update status.');
    }
    const { status } = request.data;
    if (!['AVAILABLE', 'OFFLINE'].includes(status)) {
        throw new https_1.HttpsError('invalid-argument', 'Invalid status.');
    }
    await db.collection('deliveryPartners').doc(request.auth.uid).update({
        status,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    return { success: true };
});
exports.completeDelivery = (0, https_1.onCall)(async (request) => {
    if (!request.auth || request.auth.token.role !== 'delivery_partner') {
        throw new https_1.HttpsError('permission-denied', 'Only delivery partners can complete deliveries.');
    }
    const { orderId } = request.data;
    if (!orderId) {
        throw new https_1.HttpsError('invalid-argument', 'Missing orderId.');
    }
    const partnerId = request.auth.uid;
    await db.runTransaction(async (t) => {
        const orderRef = db.collection('orders').doc(orderId);
        const orderDoc = await t.get(orderRef);
        if (!orderDoc.exists) {
            throw new https_1.HttpsError('not-found', 'Order not found.');
        }
        const orderData = orderDoc.data();
        if (orderData?.deliveryPartnerId !== partnerId) {
            throw new https_1.HttpsError('permission-denied', 'You are not assigned to this order.');
        }
        if (orderData?.status !== 'OUT_FOR_DELIVERY' && orderData?.status !== 'ASSIGNED') {
            throw new https_1.HttpsError('failed-precondition', 'Order must be out for delivery or assigned to complete.');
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
//# sourceMappingURL=delivery.js.map