
const fs = require('fs');
let code = fs.readFileSync('src/pages/WalletPage.jsx', 'utf8');

const startIdx = code.indexOf(      time: '02:05 PM',);
const endIdx = code.indexOf(  // Real-time listener for delivered orders);

if (startIdx !== -1 && endIdx !== -1) {
    code = code.substring(0, startIdx) + \
  // Real-time listener for Wallet and Transactions
  useEffect(() => {
    if (!user?.uid) return

    // 1. Listen to Wallet Balance
    const unsubWallet = onSnapshot(doc(db, 'wallets', user.uid), (docSnap) => {
      if (docSnap.exists()) {
        setWalletBalance(docSnap.data().balance || 0)
        setCodCollected(docSnap.data().codCollected || 0)
      }
    })

    // 2. Listen to Transactions
    const q = query(collection(db, 'walletTransactions'), where('partnerId', '==', user.uid))
    const unsubTxns = onSnapshot(q, (snap) => {
      const txns = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      txns.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0))
      setTransactions(txns)
    })

    return () => {
      unsubWallet()
      unsubTxns()
    }
  }, [user])

\ + code.substring(endIdx);
    fs.writeFileSync('src/pages/WalletPage.jsx', code);
}

