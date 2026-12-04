import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getStoreSettings } from '../lib/api.js';
import { db } from '../lib/firebase.js';
import { collection, doc, onSnapshot, query, where, setDoc, addDoc, serverTimestamp, increment, orderBy } from 'firebase/firestore';

export default function Wallet() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [balance, setBalance] = useState(0);
  const [addAmount, setAddAmount] = useState('');
    const [showQRModal, setShowQRModal] = useState(false);
  const [storeUpiId, setStoreUpiId] = useState('freshtokry@upi');
  const [transactions, setTransactions] = useState([]);

    useEffect(() => {
    getStoreSettings().then(s => {
      if (s?.upiId) setStoreUpiId(s.upiId);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsubWallet = onSnapshot(doc(db, 'wallets', user.uid), (docSnap) => {
      if (docSnap.exists()) {
        setBalance(docSnap.data().balance || 0);
      }
    });

    const q = query(
      collection(db, 'walletTransactions'),
      where('userId', '==', user.uid),
      orderBy('timestamp', 'desc')
    );
    const unsubTransactions = onSnapshot(q, (snapshot) => {
      const txs = [];
      snapshot.forEach((doc) => {
        txs.push({ id: doc.id, ...doc.data() });
      });
      setTransactions(txs);
    });

    return () => {
      unsubWallet();
      unsubTransactions();
    };
  }, [user]);

  const handleAddMoney = (e) => {
    e.preventDefault();
    const amt = Number(addAmount);
    if (!addAmount || amt <= 0) return;
    if (amt < 200) { alert('Minimum amount is ₹200'); return; }
    if (amt > 2000) { alert('Maximum amount is ₹2000'); return; }
    setShowQRModal(true);
  };

  const handlePaymentDone = async () => {
    if (!user || !addAmount) return;
    const amount = Number(addAmount);
    
    // Calculate bonus: ₹10 extra if adding ₹500 or more
    const bonus = amount >= 500 ? 10 : 0;
    const totalCredit = amount + bonus;

    // Update wallet balance (amount + bonus)
    await setDoc(doc(db, 'wallets', user.uid), {
      balance: increment(totalCredit)
    }, { merge: true });

    // Log the main recharge transaction
    await addDoc(collection(db, 'walletTransactions'), {
      userId: user.uid,
      type: 'credit',
      amount: amount,
      description: 'Added to FTWallet via UPI',
      timestamp: serverTimestamp()
    });

    // Log bonus transaction separately if applicable
    if (bonus > 0) {
      await addDoc(collection(db, 'walletTransactions'), {
        userId: user.uid,
        type: 'credit',
        amount: bonus,
        description: 'Recharge Bonus (₹500+ top-up)',
        timestamp: serverTimestamp()
      });
    }

    setShowQRModal(false);
    setAddAmount('');
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      {/* Header */}
      <div className="bg-white sticky top-0 z-10 border-b border-gray-200 shadow-sm p-4 flex items-center">
        <button onClick={() => navigate(-1)} className="mr-4 text-gray-600 hover:text-gray-900">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h1 className="text-xl font-bold text-gray-800">FTWallet</h1>
      </div>

      <div className="p-4 space-y-6 max-w-lg mx-auto">
        {/* Hero Card */}
        <div className="bg-green-600 text-white rounded-xl shadow-sm border p-6 flex flex-col items-center justify-center space-y-2">
          <h2 className="text-sm font-medium opacity-90">Current Balance</h2>
          <p className="text-4xl font-bold">₹{balance}</p>
        </div>

        {/* Add Money Section */}
        <div className="bg-white rounded-xl shadow-sm border p-4">
          <h3 className="font-semibold text-gray-800 mb-2">Add Money to FTWallet</h3>
          <p className="text-xs text-gray-500 mb-4">Min: ₹200 · Max: ₹2000 · ₹500+ recharge gets ₹10 bonus!</p>
          <form onSubmit={handleAddMoney} className="space-y-4">
            <input
              type="number"
              value={addAmount}
              onChange={(e) => setAddAmount(e.target.value)}
              placeholder="Enter amount (₹200 - ₹2000)"
              className="w-full border border-gray-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-green-600"
              min="200"
              max="2000"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setAddAmount('200')} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">+ ₹200</button>
              <button type="button" onClick={() => setAddAmount('500')} className="flex-1 py-2 border border-green-300 bg-green-50 rounded-lg text-sm text-green-700 font-semibold hover:bg-green-100">+ ₹500 🎁</button>
              <button type="button" onClick={() => setAddAmount('1000')} className="flex-1 py-2 border border-green-300 bg-green-50 rounded-lg text-sm text-green-700 font-semibold hover:bg-green-100">+ ₹1000 🎁</button>
            </div>
            <button
              type="submit"
              disabled={!addAmount || Number(addAmount) < 200 || Number(addAmount) > 2000}
              className="w-full bg-green-600 text-white font-semibold py-3 rounded-lg hover:bg-green-700 disabled:opacity-50"
            >
              {Number(addAmount) >= 500 ? `Proceed to Add ₹${addAmount} (+₹10 Bonus!)` : `Proceed to Add ₹${addAmount || '0'}`}
            </button>
          </form>
        </div>

        {/* Transaction History */}
        <div className="bg-white rounded-xl shadow-sm border p-4">
          <h3 className="font-semibold text-gray-800 mb-4">Transaction History</h3>
          {transactions.length === 0 ? (
            <p className="text-gray-500 text-center py-4 text-sm">No transactions yet.</p>
          ) : (
            <div className="space-y-4">
              {transactions.map(tx => (
                <div key={tx.id} className="flex justify-between items-center border-b border-gray-100 pb-2 last:border-0 last:pb-0">
                  <div>
                    <p className="text-sm font-medium text-gray-800">{tx.description}</p>
                    <p className="text-xs text-gray-500">
                      {tx.timestamp ? new Date(tx.timestamp.toDate()).toLocaleString() : 'Just now'}
                    </p>
                  </div>
                  <div className={`font-semibold ${tx.type === 'credit' ? 'text-green-600' : 'text-gray-800'}`}>
                    {tx.type === 'credit' ? '+' : '-'}₹{tx.amount}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* QR Code Modal */}
      {showQRModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl w-full max-w-sm p-6 flex flex-col items-center">
            <h3 className="text-lg font-bold text-gray-800 mb-2">Scan & Pay</h3>
            <p className="text-sm text-gray-500 mb-6 text-center">Scan this QR code with any UPI app to add money to your wallet.</p>
            
                          <img 
                src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(`upi://pay?pa=${storeUpiId}&pn=FreshTokry&am=${addAmount}`)}`} 
                alt="UPI QR Code"  
              className="w-48 h-48 mb-6"
            />
            
            <p className="text-xl font-bold text-gray-800 mb-6">₹{addAmount}</p>

            <button 
              onClick={handlePaymentDone}
              className="w-full bg-green-600 text-white font-semibold py-3 rounded-lg hover:bg-green-700 mb-3"
            >
              I have paid
            </button>
            <button 
              onClick={() => setShowQRModal(false)}
              className="w-full bg-gray-100 text-gray-700 font-semibold py-3 rounded-lg hover:bg-gray-200"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
