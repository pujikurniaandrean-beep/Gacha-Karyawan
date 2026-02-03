import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getFirestore, 
  doc, 
  getDoc, 
  setDoc, 
  onSnapshot 
} from 'firebase/firestore';
import { 
  getAuth, 
  signInAnonymously, 
  signInWithCustomToken, 
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  RotateCw, 
  Trophy, 
  History, 
  CheckCircle2, 
  AlertCircle,
  Loader2,
  IdCard,
  Laptop,
  CupSoda,
  ShoppingBag,
  Key,
  CalendarDays,
  X
} from 'lucide-react';

// Konfigurasi Firebase
const firebaseConfig = JSON.parse(__firebase_config);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'gacha-roulette-karyawan';

// --- KONFIGURASI GOOGLE SHEETS ---
// Pastikan URL ini adalah URL Web App (hasil Deploy terbaru) dari Google Apps Script Anda
const GOOGLE_SCRIPT_URL = "https://script.google.com/a/macros/wingscorp.com/s/AKfycbwyLjYGGmMSUiTdyu88PLHrL_MjX5yM6Bn7gFqlsqTiYqlAw31V7aSUF_WxJ0PbGhKS-Q/exec"; 

// Daftar Item Hadiah
const ITEMS = [
  { id: 1, name: 'Laptop Sleeve', color: '#FF6B6B', icon: <Laptop size={48} /> },
  { id: 2, name: 'Tumbler', color: '#4ECDC4', icon: <CupSoda size={48} /> },
  { id: 3, name: 'Totebag', color: '#45B7D1', icon: <ShoppingBag size={48} /> },
  { id: 4, name: 'Keychain', color: '#96CEB4', icon: <Key size={48} /> }
];

// Database Internal Karyawan
const EMPLOYEE_DB = {
  '09333': 'Puji Kurnia Andrean',
  '11027': 'Muhammad Shivaki',
  '08584': 'Hari Rezky'
};

// --- Singleton Audio Context untuk menghindari masalah browser ---
let globalAudioCtx = null;
const getAudioContext = () => {
  if (!globalAudioCtx) {
    globalAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return globalAudioCtx;
};

// Fungsi Suara Detak (Tick)
const playTickSound = () => {
  const ctx = getAudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square'; 
  osc.frequency.setValueAtTime(120, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(10, ctx.currentTime + 0.03);
  gain.gain.setValueAtTime(0.04, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.03);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.03);
};

// Fungsi Suara Kemenangan
const playWinSound = () => {
  const ctx = getAudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  const playNote = (freq, start, duration) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
    gain.gain.setValueAtTime(0, ctx.currentTime + start);
    gain.gain.linearRampToValueAtTime(0.15, ctx.currentTime + start + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + start);
    osc.stop(ctx.currentTime + start + duration);
  };
  playNote(523.25, 0, 0.4); 
  playNote(659.25, 0.1, 0.4); 
  playNote(783.99, 0.2, 0.6); 
  playNote(1046.50, 0.4, 0.8); 
};

export default function App() {
  const [user, setUser] = useState(null);
  const [nik, setNik] = useState('');
  const [userName, setUserName] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userData, setUserData] = useState(null);
  const [isSpinning, setIsSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);

  // Inisialisasi Auth (Rule 3)
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Auth error:", err);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  // Sinkronisasi data user dari Firestore (Rule 1)
  useEffect(() => {
    if (!user || !isLoggedIn || !nik) return;
    const userDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'gacha_users', nik);
    const unsubscribe = onSnapshot(userDocRef, (docSnap) => {
      if (docSnap.exists()) {
        setUserData(docSnap.data());
      }
    }, (err) => {
      console.error("Firestore sync error:", err);
    });
    return () => unsubscribe();
  }, [user, isLoggedIn, nik]);

  // Fungsi Kirim Data ke Google Sheet
  const sendToGoogleSheet = async (data) => {
    if (!GOOGLE_SCRIPT_URL) return;
    try {
      await fetch(GOOGLE_SCRIPT_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    } catch (err) {
      console.error("Gagal mengirim ke Google Sheet:", err);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!nik || nik.length !== 5) {
      setError('Masukkan 5 digit NIK Karyawan');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const userDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'gacha_users', nik);
      const docSnap = await getDoc(userDocRef);
      if (docSnap.exists()) {
        setUserName(docSnap.data().name);
        setUserData(docSnap.data());
        setIsLoggedIn(true);
      } else {
        let name = EMPLOYEE_DB[nik];
        if (!name) name = prompt(`NIK ${nik} belum terdaftar. Masukkan Nama Karyawan:`);
        if (name) {
          const newData = { nik, name, wonItems: [], lastSpinDate: null };
          await setDoc(userDocRef, newData);
          setUserName(name);
          setUserData(newData);
          setIsLoggedIn(true);
        } else {
          setError('Nama diperlukan.');
        }
      }
    } catch (err) {
      setError('Gagal menghubungi database.');
    } finally {
      setLoading(false);
    }
  };

  const spinRoulette = async () => {
    if (isSpinning || !userData || !user) return;
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') ctx.resume();

    const availableItems = ITEMS.filter(item => !userData.wonItems.includes(item.id));
    if (availableItems.length === 0) {
      setError('Selamat! Anda sudah memiliki semua hadiah.');
      return;
    }

    const today = new Date().toISOString().split('T')[0];
    if (userData.lastSpinDate === today) {
      setError('Jatah hari ini sudah habis. Coba lagi besok!');
      return;
    }

    setIsSpinning(true);
    setError('');
    setResult(null);

    const winner = availableItems[Math.floor(Math.random() * availableItems.length)];
    const itemIndex = ITEMS.findIndex(i => i.id === winner.id);
    const sliceAngle = 360 / ITEMS.length;
    const extraDegrees = 360 - (itemIndex * sliceAngle) - (sliceAngle / 2);
    const totalRotation = rotation + (360 * 10) + extraDegrees; 
    setRotation(totalRotation);

    let startTime = Date.now();
    const duration = 4000;
    const tickLoop = () => {
      let elapsed = Date.now() - startTime;
      if (elapsed >= duration) return;
      playTickSound();
      let progress = elapsed / duration;
      let nextDelay = 50 + (Math.pow(progress, 3) * 450); 
      setTimeout(tickLoop, nextDelay);
    };
    tickLoop();

    setTimeout(async () => {
      setIsSpinning(false);
      setResult(winner);
      setShowModal(true);
      playWinSound();

      // MAPPING DATA SESUAI PERMINTAAN KOLOM SPREADSHEET
      const logData = {
        training_label: "Most Active Participants Training",
        tanggal: new Date().toLocaleDateString('id-ID'),
        nik: nik,
        nama_peserta: userName,
        item: winner.name
      };

      try {
        const userDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'gacha_users', nik);
        await setDoc(userDocRef, {
          ...userData,
          wonItems: [...userData.wonItems, winner.id],
          lastSpinDate: today
        }, { merge: true });

        // Kirim data ke Spreadsheet
        sendToGoogleSheet(logData);

      } catch (err) {
        console.error("Gagal simpan data:", err);
      }
    }, duration);
  };

  const remainingCount = ITEMS.length - (userData?.wonItems?.length || 0);
  const todaySpinUsed = userData?.lastSpinDate === new Date().toISOString().split('T')[0];

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl p-8 border-t-8 border-indigo-600 text-left">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-indigo-50 text-indigo-600 rounded-2xl mb-4 rotate-3 shadow-sm">
              <IdCard size={40} />
            </div>
            <h1 className="text-3xl font-black text-slate-800 tracking-tight italic text-center leading-none">LUCKY EMPLOYEE</h1>
            <p className="text-slate-400 text-sm mt-2 uppercase tracking-widest font-bold text-center">Portal Undian Internal</p>
          </div>
          <form onSubmit={handleLogin} className="space-y-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 text-left block">NIK (5 DIGIT)</label>
              <input
                type="text"
                maxLength={5}
                value={nik}
                onChange={(e) => setNik(e.target.value.replace(/\D/g, '').substring(0, 5))}
                className="w-full px-6 py-5 bg-slate-50 border-2 border-slate-100 rounded-2xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 transition-all outline-none text-center text-3xl font-black tracking-[0.4em] text-slate-700 placeholder:text-slate-200"
                placeholder="00000"
              />
            </div>
            {error && (
              <div className="flex items-center gap-2 p-4 bg-red-50 text-red-600 rounded-2xl text-xs font-bold animate-shake">
                <AlertCircle size={16} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <button type="submit" disabled={loading} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black py-5 rounded-2xl shadow-xl transition-all flex items-center justify-center gap-3 disabled:opacity-50 active:scale-95 text-lg">
              {loading ? <Loader2 className="animate-spin" /> : 'LOGIN & MULAI'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col lg:flex-row p-6 gap-8 relative overflow-hidden font-sans">
      {/* Modal Hadiah */}
      {showModal && result && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/90 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white rounded-[40px] shadow-2xl max-w-sm w-full p-10 text-center relative animate-in zoom-in duration-300">
            <button onClick={() => setShowModal(false)} className="absolute top-8 right-8 text-slate-300 hover:text-slate-600 transition-all"><X size={24} /></button>
            <div className="mb-6 flex justify-center"><div className="bg-yellow-100 text-yellow-600 p-4 rounded-full animate-bounce"><Trophy size={48} /></div></div>
            <div className="inline-block bg-indigo-600 text-white text-[10px] font-black px-4 py-1 rounded-full uppercase tracking-widest mb-4">NEW REWARD COLLECTED!</div>
            <div className="w-28 h-28 bg-slate-50 text-indigo-600 rounded-3xl flex items-center justify-center mx-auto mb-6 border-2 border-slate-100">{React.cloneElement(result.icon, { size: 64 })}</div>
            <h2 className="text-4xl font-black text-slate-800 tracking-tighter mb-2 text-center leading-none">{result.name.toUpperCase()}</h2>
            <p className="text-slate-500 font-medium mb-10 text-sm leading-relaxed text-center">Selamat <b>{userName}</b>!<br/>Item ini telah otomatis terdata di sistem.</p>
            <button onClick={() => setShowModal(false)} className="w-full py-5 bg-indigo-600 text-white font-black rounded-2xl shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-95">SIMPAN KE INVENTORY</button>
          </div>
        </div>
      )}

      <div className="w-full lg:w-96 space-y-6">
        <div className="bg-white p-8 rounded-3xl shadow-xl border-b-8 border-indigo-600 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-50 rounded-bl-full -mr-8 -mt-8 opacity-50"></div>
          <div className="flex items-center gap-4 mb-8 relative text-left">
            <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-2xl flex items-center justify-center text-2xl font-black shadow-lg">{userName.charAt(0)}</div>
            <div className="text-left">
              <h2 className="font-black text-slate-800 text-xl leading-tight text-left">{userName}</h2>
              <p className="text-xs text-indigo-500 font-mono font-bold uppercase tracking-tight text-left">Karyawan: {nik}</p>
            </div>
          </div>
          <div className="space-y-4 text-left">
            <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] flex items-center gap-2"><History size={14} className="text-indigo-400" /> Inventory Hadiah</h3>
            <div className="grid grid-cols-1 gap-3">
              {ITEMS.map(item => {
                const isWon = userData?.wonItems?.includes(item.id);
                return (
                  <div key={item.id} className={`flex items-center justify-between p-4 rounded-2xl border-2 transition-all ${isWon ? 'bg-green-50 border-green-200 scale-[1.02]' : 'bg-slate-50 border-transparent opacity-40 grayscale'}`}>
                    <div className="flex items-center gap-4">
                      <div className={isWon ? 'text-green-600' : 'text-slate-400'}>{React.cloneElement(item.icon, { size: 24 })}</div>
                      <span className={`text-sm font-black ${isWon ? 'text-green-800' : 'text-slate-500'}`}>{item.name}</span>
                    </div>
                    {isWon && <CheckCircle2 size={20} className="text-green-500" />}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="bg-amber-50 p-6 rounded-2xl border-2 border-amber-100 text-left">
           <div className="flex items-start gap-3 text-left">
             <CalendarDays className="text-amber-600 shrink-0" size={20} />
             <div className="text-left">
               <p className="text-xs font-black text-amber-800 uppercase tracking-wider text-left">Aturan Main</p>
               <p className="text-xs text-amber-700 mt-1 leading-relaxed font-medium text-left">Batas perpelatihan: 1 Putaran.<br/>Sistem dibuat secara otomatis.</p>
             </div>
           </div>
        </div>
        <button onClick={() => setIsLoggedIn(false)} className="w-full py-3 text-slate-400 text-[10px] hover:text-red-500 transition-colors uppercase font-black tracking-widest text-center">Logout Sesi</button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center space-y-12">
        <div className="relative">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-6 z-30 drop-shadow-lg"><div className="w-12 h-16 bg-yellow-400 clip-path-pointer border-x-4 border-white shadow-xl"></div></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[104%] h-[104%] border-[12px] border-white rounded-full shadow-2xl"></div>
          <div className="w-80 h-80 md:w-[500px] md:h-[500px] rounded-full border-[10px] border-indigo-500 relative overflow-hidden transition-transform duration-[4000ms] cubic-bezier(0.15, 0, 0, 1) z-10" style={{ transform: `rotate(${rotation}deg)` }}>
            {ITEMS.map((item, index) => {
              const angle = 360 / ITEMS.length;
              const rot = index * angle;
              return (
                <div key={item.id} className="absolute top-0 left-0 w-full h-full origin-center" style={{ backgroundColor: item.color, clipPath: 'polygon(50% 50%, 50% 0%, 100% 0%, 100% 50%)', transform: `rotate(${rot}deg)` }}>
                  <div className="absolute top-[25%] left-[75%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center w-40" style={{ transform: `translate(-50%, -50%) rotate(45deg)` }}>
                    <div className="text-white mb-4">{item.icon}</div>
                    <div className="text-sm md:text-xl font-black text-white uppercase tracking-tighter text-center leading-tight">
                      {item.name.split(' ').map((word, i) => (<div key={i}>{word}</div>))}
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 bg-white rounded-full shadow-lg flex items-center justify-center z-20 border-8 border-slate-50"><div className="w-16 h-16 bg-indigo-600 rounded-full flex flex-col items-center justify-center font-black text-white text-[10px] shadow-md animate-pulse"><span>ROLL</span></div></div>
          </div>
        </div>
        <div className="text-center space-y-6 max-w-md w-full">
          {!result && (
            <div className="space-y-2 text-center">
              <h2 className="text-4xl font-black text-slate-800 tracking-tighter uppercase text-center">{remainingCount === 0 ? 'KOLEKSI LENGKAP!' : 'Dapatkan Hadiah'}</h2>
              <p className="text-slate-400 text-sm font-bold uppercase tracking-[0.3em] text-center">{todaySpinUsed ? 'Kembali lagi besok' : 'Tekan tombol di bawah'}</p>
            </div>
          )}
          {error && <div className="flex items-center justify-center gap-2 p-4 bg-red-50 text-red-600 rounded-2xl text-sm font-bold border-2 border-red-100 text-center"><AlertCircle size={18} /> {error}</div>}
          <button onClick={spinRoulette} disabled={isSpinning || todaySpinUsed || remainingCount === 0} className={`w-full py-5 rounded-3xl font-black text-2xl shadow-2xl transition-all transform active:scale-95 flex items-center justify-center gap-4 border-b-8 ${isSpinning || todaySpinUsed || remainingCount === 0 ? 'bg-slate-200 text-slate-400 border-slate-300 cursor-not-allowed' : 'bg-indigo-600 text-white border-indigo-900 hover:bg-indigo-500 hover:translate-y-[-2px]'}`}>
            {isSpinning ? <><RotateCw className="animate-spin" /> MENGUNDI...</> : todaySpinUsed ? 'LIMIT TERPAKAI' : 'PUTAR ROULETTE'}
          </button>
        </div>
      </div>
      <style>{`.clip-path-pointer { clip-path: polygon(0% 0%, 100% 0%, 50% 100%); } @keyframes shake { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-5px); } 75% { transform: translateX(5px); } } .animate-shake { animation: shake 0.2s ease-in-out infinite; }`}</style>
    </div>
  );
}
