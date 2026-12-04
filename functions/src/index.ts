import * as admin from 'firebase-admin';

admin.initializeApp();

export * from './auth';
export * from './catalog';
export * from './inventory';
export * from './orders';
export * from './delivery';
