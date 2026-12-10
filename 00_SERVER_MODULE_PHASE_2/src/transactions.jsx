import React, { Fragment, useEffect, useRef, useState } from 'react';
import { ArcElement, Chart, DoughnutController, Legend, Tooltip } from 'chart.js';
import { formatDate, formatMoney } from './api';

Chart.register(ArcElement, DoughnutController, Legend, Tooltip);

export function Transactions({ request, query, revision, reload }) {
  const [page, setPage] = useState(1);
  const [payload, setPayload] = useState(null);
  const [failure, setFailure] = useState('');
  const [deleting, setDeleting] = useState(false);
  const { wallet_id, month, year } = query;

  useEffect(() => {
    const controller = new AbortController();
    request('/transactions', { query: { ...query, page, per_page: 25 }, signal: controller.signal, paginated: true })
      .then((next) => {
        if (page > next.last_page) setPage(next.last_page);
        setPayload(next);
        setFailure('');
      })
      .catch((error) => { if (error.name !== 'AbortError') setFailure(error.message); });
    return () => controller.abort();
  }, [request, wallet_id, month, year, revision, page]);

  async function remove(entry) {
    if (deleting || !window.confirm('Hapus transaksi ini?' + (entry.transfer_id ? ' Kedua sisi transfer akan dihapus.' : ''))) return;
    setDeleting(true);
    try {
      await request('/transactions/' + entry.id, { method: 'DELETE' });
      reload();
    } catch (error) {
      setFailure(error.message);
    } finally {
      setDeleting(false);
    }
  }

  return <section className="panel activity">
    <h2>{wallet_id ? 'Transaksi dompet' : 'Transaksi terbaru'}</h2>
    {failure && <p className="error" role="alert">{failure}</p>}
    {!payload && !failure && <p className="muted">Memuat transaksi…</p>}
    {payload && !payload.data.length && <p className="empty">Belum ada transaksi.</p>}
    {payload?.data.map((entry, index) => {
      const income = entry.category.type === 'INCOME';
      return <Fragment key={entry.id}>
        {payload.data[index - 1]?.date !== entry.date && <h3 className="group-date">{formatDate(entry.date)}</h3>}
        <article className="transaction" onDoubleClick={() => remove(entry)}>
          <span className={income ? 'type income' : 'type expense'} aria-hidden="true">{entry.category.icon}</span>
          <div><strong>{entry.category.name}</strong><small>{entry.wallet.name}{entry.note && ' · ' + entry.note}</small></div>
          <b className={income ? 'income-text' : 'expense-text'}>{income ? '+' : '−'} {formatMoney(entry.amount, entry.wallet.currency_code)}</b>
          <button type="button" className="icon-button" title="Hapus transaksi" aria-label={'Hapus transaksi ' + entry.category.name}
            onDoubleClick={(event) => event.stopPropagation()} onClick={() => remove(entry)} disabled={deleting}>×</button>
        </article>
      </Fragment>;
    })}
    {payload?.last_page > 1 && <nav className="pagination" aria-label="Halaman transaksi">
      <button className="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</button>
      <span>{page} / {payload.last_page}</span>
      <button className="secondary" disabled={page >= payload.last_page} onClick={() => setPage(page + 1)}>Berikutnya</button>
    </nav>}
  </section>;
}

function Donut({ title, summary, code }) {
  const canvas = useRef(null);
  useEffect(() => {
    if (!summary?.length || !canvas.current) return;
    const chart = new Chart(canvas.current, {
      type: 'doughnut',
      data: {
        labels: summary.map((entry) => entry.category.name),
        datasets: [{
          data: summary.map((entry) => entry.amount),
          backgroundColor: summary.map((entry) => entry.category.color),
          borderWidth: 1,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10 } },
          tooltip: { callbacks: { label: (context) => formatMoney(context.parsed, code) } },
        },
      },
    });
    return () => chart.destroy();
  }, [summary, code]);
  return <div className="chart">
    <h3>{title}</h3>
    {summary?.length ? <div className="canvas"><canvas ref={canvas} role="img" aria-label={summary.map((entry) =>
      entry.category.name + ': ' + formatMoney(entry.amount, code)).join(', ')} /></div>
      : <p className="muted">{summary ? 'Belum ada data bulan ini.' : 'Memuat ringkasan…'}</p>}
  </div>;
}

export function Summary({ request, query, wallet, revision }) {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const { wallet_id, month, year } = query;
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal, query: { wallet_id, month, year } };
    setSummary(null);
    Promise.all(['income', 'expense'].map((type) => request('/reports/summary-by-category/' + type, options)))
      .then(([income, expense]) => { setSummary({ income: income.summary, expense: expense.summary }); setError(''); })
      .catch((failure) => { if (failure.name !== 'AbortError') setError(failure.message); });
    return () => controller.abort();
  }, [request, wallet_id, month, year, revision]);

  return <section className="panel">
    <h2>Ringkasan bulanan</h2>
    {error ? <p className="error" role="alert">{error}</p> : <>
      <Donut title="Pemasukan" summary={summary?.income} code={wallet.currency_code} />
      <Donut title="Pengeluaran" summary={summary?.expense} code={wallet.currency_code} />
    </>}
  </section>;
}
