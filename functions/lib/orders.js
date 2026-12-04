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
exports.onOrderStatusChanged = exports.updateOrderStatus = exports.placeOrder = void 0;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-functions/v2/firestore");
const logger = __importStar(require("firebase-functions/logger"));
const haversine_1 = require("./utils/haversine");
const db = admin.firestore();
exports.placeOrder = (0, https_1.onCall)(async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'User must be authenticated.');
    }
    const { darkStoreId, deliveryLat, deliveryLng, deliveryAddress, items, deliveryFee } = request.data;
    if (!darkStoreId || !deliveryAddress || !items || !items.length) {
        throw new https_1.HttpsError('invalid-argument', 'Missing required order fields.');
    }
    let itemsTotal = 0;
    for (const item of items) {
        itemsTotal += item.unitPrice * item.quantity;
    }
    const grandTotal = itemsTotal + (deliveryFee || 0);
    const orderRef = db.collection('orders').doc();
    await db.runTransaction(async (transaction) => {
        const stockRefs = items.map((item) => db.collection('stock').doc(`${darkStoreId}_${item.productId}`));
        const stockDocs = await transaction.getAll(...stockRefs);
        const outOfStockItems = [];
        stockDocs.forEach((doc, index) => {
            if (!doc.exists) {
                outOfStockItems.push(items[index].productId);
            }
            else {
                const data = doc.data();
                if ((data?.quantity || 0) < items[index].quantity) {
                    outOfStockItems.push(items[index].productId);
                }
            }
        });
        if (outOfStockItems.length > 0) {
            throw new https_1.HttpsError('failed-precondition', `Items out of stock: ${outOfStockItems.join(', ')}`);
        }
        stockDocs.forEach((doc, index) => {
            const currentQuantity = doc.data()?.quantity || 0;
            transaction.update(doc.ref, {
                quantity: currentQuantity - items[index].quantity,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            });
        });
        const orderData = {
            customerId: request.auth?.uid,
            darkStoreId,
            deliveryPartnerId: null,
            status: 'CONFIRMED', // Auto-transition from PLACED
            deliveryLat,
            deliveryLng,
            deliveryAddress,
            itemsTotal,
            deliveryFee: deliveryFee || 0,
            grandTotal,
            etaMinutes: 15,
            items,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };
        transaction.set(orderRef, orderData);
    });
    return { id: orderRef.id, success: true };
});
exports.updateOrderStatus = (0, https_1.onCall)(async (request) => {
    if (!request.auth || request.auth.token.role !== 'admin') {
        throw new https_1.HttpsError('permission-denied', 'Only admins can update order status.');
    }
    const { orderId, status } = request.data;
    const validStatuses = ['PLACED', 'CONFIRMED', 'PACKED', 'ASSIGNED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'];
    if (!orderId || !validStatuses.includes(status)) {
        throw new https_1.HttpsError('invalid-argument', 'Invalid orderId or status.');
    }
    await db.runTransaction(async (t) => {
        const orderRef = db.collection('orders').doc(orderId);
        const doc = await t.get(orderRef);
        if (!doc.exists)
            throw new https_1.HttpsError('not-found', 'Order not found.');
        const currentStatus = doc.data()?.status;
        if (currentStatus === 'DELIVERED' || currentStatus === 'CANCELLED') {
            throw new https_1.HttpsError('failed-precondition', 'Cannot update a completed or cancelled order.');
        }
        t.update(orderRef, {
            status,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
    });
    if (status === 'PACKED') {
        const orderDoc = await db.collection('orders').doc(orderId).get();
        const data = orderDoc.data();
        if (data) {
            const storeDoc = await db.collection('darkStores').doc(data.darkStoreId).get();
            if (storeDoc.exists) {
                await assignNearestPartner(orderId, storeDoc.data()?.lat, storeDoc.data()?.lng);
            }
        }
    }
    return { success: true };
});
exports.onOrderStatusChanged = (0, firestore_1.onDocumentUpdated)('orders/{orderId}', async (event) => {
    const newData = event.data?.after.data();
    const oldData = event.data?.before.data();
    const orderId = event.params.orderId;
    if (newData && oldData && newData.status !== oldData.status) {
        logger.info(`Order ${orderId} changed status from ${oldData.status} to ${newData.status}`);
        // Mock FCM notification here
        logger.info(`Sending notification to user ${newData.customerId}: Your order is now ${newData.status}`);
    }
});
async function assignNearestPartner(orderId, pickupLat, pickupLng) {
    try {
        const partnersSnapshot = await db.collection('deliveryPartners')
            .where('status', '==', 'AVAILABLE')
            .get();
        if (partnersSnapshot.empty) {
            logger.warn(`No delivery partners available for order ${orderId}`);
            return;
        }
        let nearestPartnerId = null;
        let minDistance = Infinity;
        let partnerRef = null;
        partnersSnapshot.forEach(doc => {
            const data = doc.data();
            const dist = (0, haversine_1.haversine)(pickupLat, pickupLng, data.lat, data.lng);
            if (dist < minDistance) {
                minDistance = dist;
                nearestPartnerId = doc.id;
                partnerRef = doc.ref;
            }
        });
        if (nearestPartnerId && partnerRef) {
            const assignmentRef = db.collection('assignments').doc();
            const batch = db.batch();
            batch.update(partnerRef, { status: 'ON_DELIVERY', updatedAt: admin.firestore.FieldValue.serverTimestamp() });
            batch.set(assignmentRef, {
                orderId,
                partnerId: nearestPartnerId,
                assignedAt: admin.firestore.FieldValue.serverTimestamp(),
                deliveredAt: null
            });
            batch.update(db.collection('orders').doc(orderId), {
                deliveryPartnerId: nearestPartnerId,
                status: 'ASSIGNED',
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            });
            await batch.commit();
            logger.info(`Order ${orderId} assigned to partner ${nearestPartnerId}`);
        }
    }
    catch (error) {
        logger.error(`Error assigning partner for order ${orderId}:`, error);
    }
}
//# sourceMappingURL=orders.js.map