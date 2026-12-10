import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { api, formatMoney } from './api';
import { AuthScreen, MoneyDialog } from './forms';
import { Summary, Transactions } from './transactions';
import './style.css';

const authKey = 'pintar-menabung-session';
const initialSession = () => {
  try {
    return JSON.parse(sessionStorage.getItem(authKey));
  } catch {
    return null;
  }
};

function App() {
  const [session, setSession] = useState(initialSession);
  const [notice, setNotice] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  const updateSession = useCallback((value) => {
    if (value) sessionStorage.setItem(authKey, JSON.stringify(value));
    else sessionStorage.removeItem(authKey);
    setSession(value);
  }, []);

  const request = useCallback(async (path, options = {}) => {
    try {
      return await api(path, { token: session?.token, ...options });
    } catch (error) {
      if (error.status === 401) updateSession(null);
      throw error;
    }
  }, [session?.token, updateSession]);

  async function logout() {
    setSigningOut(true);
    setNotice('');
    try {
      await request('/auth/logout', { method: 'POST' });
      updateSession(null);
    } catch (error) {
      if (error.status !== 401) setNotice(error.message);
    } finally {
      setSigningOut(false);
    }
  }

  const guard = (page) => session ? page : <Navigate replace to="/login" />;
  const auth = (mode) => session ? <Navigate replace to="/" /> : <AuthScreen key={mode} mode={mode} onSuccess={updateSession} />;

  return <>
    <header className="topbar">
      <div className="shell nav">
        <Link className="brand" to="/" aria-label="PintarMenabung beranda">
          <span className="brand-icon" aria-hidden="true">↗</span> Pintar<span>Menabung</span>
        </Link>
        {session && <div className="account"><span>{session.name}</span>
          <button className="secondary" onClick={logout} disabled={signingOut}>Keluar</button>
        </div>}
      </div>
    </header>
    {notice && <p className="shell error" role="alert">{notice}</p>}
    <Routes>
      <Route path="/login" element={auth('login')} />
      <Route path="/register" element={auth('register')} />
      <Route path="/" element={guard(<Dashboard request={request} name={session?.name} />)} />
      <Route path="/wallets/:walletId" element={guard(<Dashboard request={request} name={session?.name} />)} />
      <Route path="*" element={<Navigate replace to="/" />} />
    </Routes>
  </>;
}

function Dashboard({ request, name }) {
  const { walletId } = useParams();
  const location = useLocation();
  return <DashboardPage key={location.pathname} walletId={walletId} request={request} name={name} />;
}

function DashboardPage({ walletId, request, name }) {
  const [wallets, setWallets] = useState([]);
  const [wallet, setWallet] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(() => {
    const date = new Date();
    return { month: date.getMonth() + 1, year: date.getFullYear() };
  });
  const reload = () => setRevision((number) => number + 1);
  const canTransfer = wallet && wallets.some((entry) => entry.id !== wallet.id && entry.currency_code === wallet.currency_code);
  const query = walletId ? { wallet_id: walletId, ...period } : {};

  useEffect(() => {
    document.title = (walletId ? (wallet?.name || 'Detail Dompet') : 'Overview') + ' · PintarMenabung';
  }, [walletId, wallet?.name]);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([request('/wallets', options), walletId ? request('/wallets/' + walletId, options) : null])
      .then(([list, detail]) => {
        setWallets(list.wallets);
        setWallet(detail);
        setError('');
      })
      .catch((failure) => { if (failure.name !== 'AbortError') setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request, walletId, revision]);

  useEffect(() => {
    function onKey(event) {
      if (!event.altKey || event.ctrlKey || event.metaKey || dialog || event.repeat) return;
      const key = event.key.toLowerCase();
      const type = { w: 'wallet', n: 'transaction', t: 'transfer' }[key];
      if (type === 'transfer' && !canTransfer) return;
      if (type === 'transaction' && (!wallets.length || (walletId && !wallet))) return;
      if (type) {
        event.preventDefault();
        setDialog(type);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, canTransfer, wallets.length, walletId, wallet]);

  return <main className="shell dashboard">
    {walletId && <Link className="backlink" to="/">← Semua dompet</Link>}
    <section className="hero">
      <div>
        {walletId ? <WalletName wallet={wallet} request={request} reload={reload} /> : <>
          <p className="eyebrow">Ringkasan keuangan</p>
          <h1>Halo, {name}</h1>
        </>}
        {wallet && <p className="balance">{formatMoney(wallet.balance, wallet.currency_code)}</p>}
        {!walletId && <p>Lihat saldo dan catat transaksi di semua dompetmu.</p>}
      </div>
      <div className="actions">
        {walletId && <button className="secondary" title={canTransfer ? 'Alt + T' : 'Butuh dua dompet dengan mata uang yang sama'} disabled={!canTransfer} onClick={() => setDialog('transfer')}>Transfer uang</button>}
        <button className="primary" title="Alt + N" disabled={!wallets.length || Boolean(walletId && !wallet)} onClick={() => setDialog('transaction')}>+ Tambah transaksi</button>
      </div>
    </section>
    {error && <p className="error" role="alert">{error}</p>}
    {!walletId && <section className="wallet-section">
      <div className="section-heading"><h2>Dompet</h2><button className="secondary" title="Alt + W" onClick={() => setDialog('wallet')}>+ Tambah dompet</button></div>
      {loading ? <p className="muted">Memuat dompet…</p> : wallets.length ? <div className="wallet-grid">
        {wallets.map((entry) => <Link className="wallet-card" key={entry.id} to={'/wallets/' + entry.id}>
          <span className="wallet-symbol" aria-hidden="true">▤</span>
          <span className="wallet-name">{entry.name}</span>
          <strong>{formatMoney(entry.balance, entry.currency_code)}</strong>
        </Link>)}
      </div> : <p className="empty">Tambahkan dompet untuk mulai mencatat transaksi.</p>}
    </section>}
    {walletId && wallet && <div className="filters">
      <label>Bulan <select value={period.month} onChange={(event) => setPeriod({ ...period, month: Number(event.target.value) })}>
        {Array.from({ length: 12 }, (_, index) => <option key={index} value={index + 1}>
          {new Intl.DateTimeFormat('id-ID', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2025, index)))}
        </option>)}
      </select></label>
      <label>Tahun <select value={period.year} onChange={(event) => setPeriod({ ...period, year: Number(event.target.value) })}>
        {Array.from({ length: 16 }, (_, index) => <option key={index + 2015}>{index + 2015}</option>)}
      </select></label>
    </div>}
    {(!walletId || wallet) && <div className={wallet ? 'columns' : ''}>
      <Transactions key={JSON.stringify(query)} request={request} query={query} revision={revision} reload={reload} />
      {wallet && <Summary request={request} query={query} wallet={wallet} revision={revision} />}
    </div>}
    {dialog && <MoneyDialog type={dialog} wallet={wallet} wallets={wallets} request={request}
      close={() => setDialog(null)} onSuccess={() => { setDialog(null); reload(); }} />}
  </main>;
}

function WalletName({ wallet, request, reload }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleted, setDeleted] = useState(false);
  if (deleted) return <Navigate replace to="/" />;
  if (!wallet) return <h1>Detail dompet</h1>;

  async function submit(event) {
    event.preventDefault();
    const next = value.trim();
    if (!next && !window.confirm('Hapus dompet ' + wallet.name + '?')) return;
    setBusy(true);
    setError('');
    try {
      await request('/wallets/' + wallet.id, next ? { method: 'PUT', body: { name: next } } : { method: 'DELETE' });
      if (next) {
        setEditing(false);
        reload();
      } else setDeleted(true);
    } catch (failure) {
      setError(failure.fields?.name?.[0] ?? failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    {editing ? <form onSubmit={submit} className="inline-edit">
      <input autoFocus aria-label="Nama dompet" maxLength={255} value={value} onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Escape') setEditing(false); }} disabled={busy} />
      <button className="secondary" type="submit" disabled={busy}>Simpan</button>
      <small>Kosongkan nama untuk menghapus dompet.</small>
    </form> : <h1><button className="edit-name" title="Edit nama dompet" onClick={() => { setValue(wallet.name); setEditing(true); }}>{wallet.name} <span aria-hidden="true">✎</span></button></h1>}
    {error && <p className="error" role="alert">{error}</p>}
  </>;
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);
