import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, today } from './api';

const labels = { wallet: 'Tambah dompet', transaction: 'Tambah transaksi', transfer: 'Transfer uang' };

function Field({ label, name, errors, options, ...props }) {
  const message = errors?.[name]?.[0] ?? (name === 'full_name' ? errors?.name?.[0] : null);
  const input = { name, id: name, 'aria-invalid': Boolean(message), 'aria-describedby': message ? name + '-error' : undefined, ...props };
  return <div className="field">
    <label htmlFor={name}>{label}</label>
    {options ? <select {...input}>{options.map(([value, title]) => <option key={value} value={value}>{title}</option>)}</select> : <input {...input} />}
    {message && <small className="error" id={name + '-error'}>{message}</small>}
  </div>;
}

export function AuthScreen({ mode, onSuccess }) {
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);
  const registering = mode === 'register';
  useEffect(() => { document.title = (registering ? 'Register' : 'Login') + ' · PintarMenabung'; }, [registering]);

  async function submit(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setFailure(null);
    setBusy(true);
    try {
      onSuccess(await api('/auth/' + mode, { method: 'POST', body }));
    } catch (error) {
      if (error.status === 401) error.fields = { password: ['Email atau kata sandi salah.'] };
      setFailure(error);
    } finally {
      setBusy(false);
    }
  }

  return <main className="shell auth-layout">
    <section className="auth-intro">
      <p className="eyebrow">PintarMenabung</p>
      <h1>Kelola uangmu dari satu tempat.</h1>
      <p>Pantau saldo tiap dompet, catat pengeluaran dan pemasukan, serta lihat ringkasan bulananmu.</p>
    </section>
    <section className="panel auth-panel">
      <h2>{registering ? 'Buat akun' : 'Masuk'}</h2>
      <form className="form" onSubmit={submit}>
        {registering && <Field label="Nama lengkap" name="full_name" autoComplete="name" required errors={failure?.fields} />}
        <Field label="Email" name="email" type="email" autoComplete="email" required errors={failure?.fields} />
        <Field label="Kata sandi" name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'}
          minLength={registering ? 6 : undefined} required errors={failure?.fields} />
        {failure && !Object.keys(failure.fields ?? {}).length && <p className="error" role="alert">{failure.message}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Memproses…' : registering ? 'Daftar' : 'Masuk'}</button>
      </form>
      <p className="auth-switch">{registering ? 'Sudah punya akun?' : 'Belum punya akun?'}{' '}
        <Link to={registering ? '/login' : '/register'}>{registering ? 'Masuk' : 'Daftar'}</Link>
      </p>
    </section>
  </main>;
}

export function MoneyDialog({ type, wallet, wallets, request, close, onSuccess }) {
  const element = useRef(null);
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(type !== 'transfer');
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);
  const [source, setSource] = useState(String(wallet?.id ?? wallets[0]?.id ?? ''));
  const [categoryType, setCategoryType] = useState('EXPENSE');
  const sourceWallet = wallets.find((entry) => String(entry.id) === source);
  const targets = wallets.filter((entry) => entry.currency_code === sourceWallet?.currency_code && String(entry.id) !== source);
  const walletOptions = wallets.map((entry) => [entry.id, `${entry.name} (${entry.currency_code})`]);

  useEffect(() => {
    element.current.showModal();
    if (type === 'transfer') return;
    const controller = new AbortController();
    const path = type === 'wallet' ? 'currencies' : 'categories';
    request('/' + path, { signal: controller.signal })
      .then((payload) => setOptions(payload[path]))
      .catch((error) => { if (error.name !== 'AbortError') setFailure(error); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request, type]);

  async function submit(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setFailure(null);
    try {
      await request(type === 'wallet' ? '/wallets' : '/transactions', { method: 'POST', body });
      onSuccess();
    } catch (error) {
      setFailure(error);
    } finally {
      setBusy(false);
    }
  }

  const errors = failure?.fields;
  return <dialog ref={element} className="money-dialog" aria-labelledby="dialog-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) close(); }}>
    <h2 id="dialog-title">{labels[type]}</h2>
    <form className="form" onSubmit={submit}>
      {type === 'wallet' ? <>
        <Field label="Nama dompet" name="name" maxLength={255} required errors={errors} />
        <Field label="Mata uang" name="currency_code" required defaultValue="" errors={errors}
          options={[[ '', loading ? 'Memuat…' : 'Pilih mata uang' ], ...options.map((entry) => [entry.code, `${entry.code} — ${entry.name}`])]} />
      </> : <>
        <Field label={type === 'transfer' ? 'Dompet asal' : 'Dompet'} name="wallet_id" options={walletOptions}
          value={source} onChange={(event) => setSource(event.target.value)} required errors={errors} />
        {type === 'transfer' ? <Field key={source} label="Dompet tujuan" name="target_wallet_id" required defaultValue="" errors={errors}
          options={[[ '', 'Pilih dompet' ], ...targets.map((entry) => [entry.id, entry.name])]} /> : <>
          <Field label="Jenis transaksi" name="category_type" options={[[ 'EXPENSE', 'Pengeluaran' ], [ 'INCOME', 'Pemasukan' ]]}
            value={categoryType} onChange={(event) => setCategoryType(event.target.value)} />
          <Field key={categoryType} label="Kategori" name="category_id" defaultValue="" required errors={errors}
            options={[[ '', loading ? 'Memuat…' : 'Pilih kategori' ], ...options.filter((entry) => entry.type === categoryType)
              .map((entry) => [entry.id, `${entry.icon} ${entry.name}`])]} />
        </>}
        <Field label="Jumlah" name="amount" type="number" min={1} max={9007199254740991} step={1} required errors={errors} />
        <Field label="Tanggal" name="date" type="date" defaultValue={today()} required errors={errors} />
        <Field label="Catatan" name="note" maxLength={500} errors={errors} />
      </>}
      {failure && !Object.keys(errors ?? {}).length && <p className="error" role="alert">{failure.message}</p>}
      <div className="actions">
        <button type="button" className="secondary" onClick={close} disabled={busy}>Batal</button>
        <button className="primary" disabled={busy || loading}>{type === 'transfer' ? 'Transfer' : 'Simpan'}</button>
      </div>
    </form>
  </dialog>;
}
