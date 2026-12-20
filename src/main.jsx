import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, CircleHelp, Copy,
  FileText, LayoutGrid, Link2, Plus, RefreshCw, Search, Settings2, Wallet, X } from 'lucide-react';
import '@fontsource-variable/geist';
import '@fontsource-variable/manrope';
import './styles.css';

const fmt = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 7 });
const money = value => fmt.format(value / 1e7);
const words = { deposit: 'Kapora bekleniyor', balance: 'Kalan ödeme bekleniyor', paid: 'Ödendi' };
const stageTitle = { deposit: 'Kapora', balance: 'Kalan ödeme' };
const shortCode = id => `KL-${id.slice(0, 6).toUpperCase()}`;
const tokenKey = 'kaporalink-admin';

async function api(path, method = 'GET', body) {
  const headers = { Accept: 'application/json' };
  const token = sessionStorage.getItem(tokenKey);
  if (token && (path === '/invoices' || path === '/fystack/check')) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(70000) });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error || 'İşlem tamamlanamadı.'), { status: res.status });
  return data;
}

function Brand() { return <span className="brand"><span className="brand-mark"><Link2 size={21} strokeWidth={2.5}/></span>KaporaLink</span>; }
function Network() { return <span className="network"><i/> Stellar Testnet</span>; }
function Money({ value, asset }) { return <>{money(value)} <small>{asset}</small></>; }
function Status({ invoice }) { return <span className={`status ${invoice.status}`}><i/>{words[invoice.status]}</span>; }
function Explorer({ hash }) { return <a className="explorer" href={`https://stellar.expert/explorer/testnet/tx/${hash}`} target="_blank" rel="noreferrer">{hash.slice(0, 9)}…{hash.slice(-5)} <ArrowUpRight size={14}/></a>; }

function Rail({ invoice, hero = false }) {
  return <div className={`rail ${hero ? 'rail-hero' : ''}`}>
    {invoice.stages.map((stage, index) => <div className="rail-step" key={stage.id}>
      <span className={`step-mark ${!stage.due ? 'done' : index === 0 || !invoice.stages[0].due ? 'active' : ''}`}>
        {stage.due ? <span/> : <Check size={15} strokeWidth={2.6}/>}
      </span>
      <div><strong>{stageTitle[stage.id]}</strong><div className="stage-label">{!stage.due ? 'Alındı' : stage.received ? `${money(stage.due)} ${invoice.asset} kaldı` : 'Bekleniyor'}</div></div>
      <span className="rail-amount"><Money value={stage.target} asset={invoice.asset}/></span>
    </div>)}
  </div>;
}

function Dialog({ title, onClose, children }) {
  const ref = useRef();
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} onCancel={onClose} onClick={event => { if (event.target === ref.current) onClose(); }}>
    <div className="dialog-content"><div className="dialog-title"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Kapat"><X size={20}/></button></div>{children}</div>
  </dialog>;
}

function NewInvoice({ config, onClose, onCreate }) {
  const [mode, setMode] = useState(config.configured ? 'sandbox' : 'demo');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const asset = mode === 'demo' ? 'XLM' : config.fystackAsset;
  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError('');
    try { onCreate(await api('/invoices', 'POST', { ...Object.fromEntries(new FormData(event.currentTarget)), mode })); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <Dialog title="Tahsilat oluştur" onClose={onClose}><form onSubmit={submit} className="form">
    <label>Proje adı<input name="project" placeholder="Web sitesi tasarımı" required minLength={2} maxLength={100} /></label>
    <label>Müşteri adı<input name="client" placeholder="Studio Norte" required minLength={2} maxLength={80}/></label>
    <label>Ödeme ortamı<select value={mode} onChange={event => setMode(event.target.value)}><option value="demo">Stellar Testnet · örnek cüzdan</option><option value="sandbox" disabled={!config.configured}>Fystack Sandbox{config.configured ? '' : ' · ayar gerekli'}</option></select></label>
    <div className="fields"><label>Toplam ({asset})<input name="total" defaultValue="100" inputMode="decimal" required /></label><label>Kapora ({asset})<input name="deposit" defaultValue="30" inputMode="decimal" required /></label></div>
    {error && <p className="warning" role="alert">{error}</p>}
    <button className="button primary full" disabled={busy}>{busy ? 'Oluşturuluyor…' : 'Ödeme linki oluştur'} <ArrowRight size={17}/></button>
  </form></Dialog>;
}

function Dashboard({ notify }) {
  const [invoices, setInvoices] = useState(null);
  const [config, setConfig] = useState({ configured: false, fystackAsset: 'USDC' });
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const [mode, setMode] = useState('ledger');
  const [modal, setModal] = useState(false);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [checking, setChecking] = useState(false);
  const [connection, setConnection] = useState(null);
  useEffect(() => {
    api('/config').then(setConfig).catch(err => setError(err.message));
    load();
  }, []);
  async function load() {
    try { setInvoices(await api('/invoices')); setLocked(false); setError(''); }
    catch (err) { setLocked(err.status === 401); setError(err.message); }
  }
  async function check() {
    setChecking(true); setConnection(null);
    try { setConnection(await api('/fystack/check', 'POST', {})); }
    catch (err) { setConnection({ error: err.message }); }
    finally { setChecking(false); }
  }
  const rows = invoices || [];
  const featured = rows.find(invoice => invoice.status !== 'paid') || rows[0];
  const visible = rows.filter(invoice => (filter === 'all' || (filter === 'open' ? invoice.status !== 'paid' : invoice.status === 'paid'))
    && `${invoice.project} ${invoice.client} ${shortCode(invoice.id)}`.toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')));

  return <div className="shell">
    <aside className="sidebar"><a href="/" className="identity" aria-label="KaporaLink ana sayfa"><Brand/></a>
      <nav aria-label="Çalışma alanı"><p>Çalışma alanı</p>
        <button onClick={() => setMode('ledger')} className={mode === 'ledger' ? 'selected' : ''}><LayoutGrid size={17}/> Tahsilatlar</button>
        <button onClick={() => setMode('settings')} className={mode === 'settings' ? 'selected' : ''}><Settings2 size={17}/> Bağlantı</button>
      </nav>
      <div className="sidebar-footer"><span className="small-square"><CircleHelp size={18}/></span><div><strong>{config.configured ? 'Sandbox ayarlı' : 'Önizleme ortamı'}</strong><span>{config.configured ? 'Fystack bağlantısı' : 'Test varlıklarıyla çalışır'}</span></div></div>
    </aside>
    <div className="workspace"><header className="topbar"><span className="crumb"><span>Çalışma alanı</span> / <strong>{mode === 'ledger' ? 'Tahsilatlar' : 'Bağlantı'}</strong></span><Network/></header>
    <main className="container">
    {mode === 'settings' ? <><div className="page-heading"><div><h1>Bağlantı</h1><p>Stellar Testnet ve tahsilat cüzdanını kontrol edin.</p></div></div>
      <section className="panel integration"><span className="small-square"><Wallet size={22}/></span><h2>Fystack Sandbox</h2><p>{config.configured ? 'Sandbox ayarları bulundu. Cüzdan adresini ve ağdaki durumunu doğrulayın.' : 'Sandbox kimlik bilgilerini sunucudaki .env dosyasına ekleyin ve uygulamayı yeniden başlatın.'}</p><button className="button primary" onClick={check} disabled={!config.configured || checking}><RefreshCw size={16}/>{checking ? 'Kontrol ediliyor…' : 'Bağlantıyı kontrol et'}</button>
        {connection?.error && <p className="warning" role="alert">{connection.error}</p>}
        {connection?.address && <p className="success"><Check size={17}/> Stellar Testnet · {connection.asset}<code>{connection.address}</code></p>}
      </section></> : <>
      <div className="page-heading"><div><h1>Tahsilatlar</h1><p>Kapora ve kalan ödemeyi tek bağlantıdan takip edin.</p></div><button disabled={locked || !invoices} className="button primary" onClick={() => setModal(true)}><Plus size={19}/> Yeni tahsilat</button></div>
      {locked ? <form className="panel form lock-form" onSubmit={event => { event.preventDefault(); sessionStorage.setItem(tokenKey, new FormData(event.currentTarget).get('token')); load(); }}><label>Panel erişim anahtarı<input name="token" type="password" autoComplete="current-password" required/></label><button className="button primary">Paneli aç</button>{error && <p className="warning">{error}</p>}</form> : <>
        {error && <p className="warning" role="alert">{error} <button className="text-button" onClick={load}>Tekrar dene</button></p>}
        <section className="feature">
          <div className="feature-main"><span className="feature-kicker"><ArrowDownLeft size={16}/> {featured ? 'Öne çıkan tahsilat' : 'İlk tahsilat'}</span><h2>{featured?.project || 'Bir ödeme bağlantısı oluşturun'}</h2><p>{featured ? `${featured.client} · ${shortCode(featured.id)}` : 'Kapora ve kalan tutarı aynı müşteriye iletin.'}</p>
          {featured ? <a className="button feature-button" href={`/pay/${featured.id}`}>Ödeme bağlantısını aç <ArrowUpRight size={17}/></a> : <button className="button feature-button" onClick={() => setModal(true)} disabled={!invoices}>Tahsilat oluştur <ArrowRight size={17}/></button>}</div>
          <div className="feature-detail">{featured ? <><div className="feature-total"><span>Toplam tahsilat</span><strong><Money value={featured.total} asset={featured.asset}/></strong></div><Rail invoice={featured} hero/></> : <div className="empty-feature"><FileText size={44}/></div>}</div>
        </section>
        <div className="stats">{[['Tahsilat bağlantısı', rows.length], ['Ödeme bekleyen', rows.filter(row => row.status !== 'paid').length], ['Tamamlanan', rows.filter(row => row.status === 'paid').length]].map(([label, count]) => <div className="panel stat" key={label}><span>{label}</span><strong>{invoices ? count : '—'}</strong></div>)}</div>
        <section className="panel ledger"><div className="ledger-header"><h2>Ödeme bağlantıları</h2><div className="ledger-actions"><label className="search"><Search size={16}/><input aria-label="Proje veya müşteri ara" placeholder="Proje veya müşteri ara" value={query} onChange={e => setQuery(e.target.value)}/></label><label className="select"><select aria-label="Ödeme durumu" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">Tüm durumlar</option><option value="open">Bekleyen</option><option value="paid">Ödendi</option></select><ChevronDown size={15}/></label></div></div>
          <div className="table-scroll"><table><thead><tr><th>Proje</th><th>Durum</th><th className="align-right">Toplam</th><th className="align-right">Kalan</th><th><span className="sr-only">Bağlantı</span></th></tr></thead><tbody>
            {visible.map(invoice => <tr key={invoice.id}><td><a className="row-name" href={`/pay/${invoice.id}`}><span className="small-square"><FileText size={17}/></span><span><strong>{invoice.project}</strong><small>{invoice.client} · {shortCode(invoice.id)}</small></span></a></td><td><Status invoice={invoice}/></td><td className="align-right numeric"><Money value={invoice.total} asset={invoice.asset}/></td><td className="align-right numeric"><Money value={invoice.due} asset={invoice.asset}/></td><td><a className="icon-button" aria-label={`${invoice.project} ödeme bağlantısı`} href={`/pay/${invoice.id}`}><ArrowUpRight size={17}/></a></td></tr>)}
          </tbody></table></div>{!visible.length && <p className="empty-state">{invoices ? 'Gösterilecek tahsilat yok.' : 'Tahsilatlar yükleniyor…'}</p>}
        </section>
      </>}
    </>}
    </main></div>
    {modal && <NewInvoice config={config} onClose={() => setModal(false)} onCreate={invoice => { setInvoices([invoice, ...rows]); setModal(false); notify('Ödeme bağlantısı oluşturuldu'); location.href = `/pay/${invoice.id}`; }}/>}
  </div>;
}

function Payment({ id, notify }) {
  const [invoice, setInvoice] = useState();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [manual, setManual] = useState(false);
  const [txHash, setTxHash] = useState('');
  useEffect(() => { api(`/pay/${id}`).then(setInvoice).catch(err => setError(err.message)); }, [id]);
  useEffect(() => {
    if (!invoice || invoice.status === 'paid' || invoice.mode === 'demo' || busy) return;
    let active = true;
    const t = setInterval(() => api(`/pay/${id}/sync`, 'POST', {}).then(data => { if (active) setInvoice(data); }).catch(() => {}), 12000);
    return () => { active = false; clearInterval(t); };
  }, [id, invoice?.status, invoice?.mode, busy]);
  const stage = invoice?.stages.find(item => item.due);
  async function copy(value) {
    try { await navigator.clipboard.writeText(value); notify('Panoya kopyalandı'); }
    catch { setError('Panoya erişilemedi. Metni seçerek kopyalayabilirsiniz.'); }
  }
  async function action(kind) {
    setBusy(kind); setError('');
    try {
      if (kind === 'wallet') {
        const { requestAccess, getNetwork, isConnected, signTransaction } = await import('@stellar/freighter-api');
        if (!(await isConnected()).isConnected) throw new Error('Freighter bulunamadı. Cüzdan eklentisini açın veya ödeme bilgilerini kopyalayın.');
        if ((await getNetwork()).network !== 'TESTNET') throw new Error('Freighter’da Testnet ağına geçin.');
        const access = await requestAccess();
        if (access.error || !access.address) throw new Error('Freighter cüzdan erişimi verilmedi.');
        const tx = await api(`/pay/${id}/prepare`, 'POST', { stage: stage.id, address: access.address });
        const signature = await signTransaction(tx.xdr, { networkPassphrase: tx.networkPassphrase, address: access.address });
        if (signature.error || !signature.signedTxXdr) throw new Error('İşlem imzalanmadı.');
        const response = await fetch('https://horizon-testnet.stellar.org/transactions', { method: 'POST', body: new URLSearchParams({ tx: signature.signedTxXdr }), signal: AbortSignal.timeout(25000) });
        const result = await response.json();
        if (!response.ok) throw new Error(`Stellar işlemi tamamlanmadı${result.extras?.result_codes?.operations?.[0] ? ` (${result.extras.result_codes.operations[0]})` : ''}.`);
        setInvoice(await api(`/pay/${id}/sync`, 'POST', { hash: result.hash }));
      } else {
        const updated = await api(`/pay/${id}/${kind === 'demo' ? 'demo' : 'sync'}`, 'POST', kind === 'demo' ? { stage: stage.id } : kind === 'hash' ? { hash: txHash.trim() } : {});
        setInvoice(updated);
        if (kind === 'hash' && !updated.payments.some(payment => payment.hash === txHash.trim().toLowerCase())) {
          throw new Error('İşlem bu tahsilatın alıcısı, varlığı veya referansıyla eşleşmedi.');
        }
      }
      notify(kind === 'sync' ? 'Stellar kayıtları güncellendi' : 'Ödeme kaydı kontrol edildi');
    } catch (err) { setError(err.message); }
    finally { setBusy(''); }
  }
  return <div className="pay-page"><header className="pay-header"><a href="/" aria-label="Tahsilat paneli"><Brand/></a><Network/></header>
  <main className="pay-wrap"><a className="back" href="/"><ArrowLeft size={16}/> Tahsilat paneli</a>
  {invoice ? <div className="pay-grid"><section className="pay-summary feature"><span className="feature-kicker"><FileText size={17}/> {shortCode(invoice.id)}</span><h1>{invoice.project}</h1><p>{invoice.client}</p><div className="pay-total"><span>Toplam</span><strong><Money value={invoice.total} asset={invoice.asset}/></strong></div><Rail invoice={invoice} hero/></section>
  <div className="pay-right"><section className="panel pay-card"><div className="pay-card-top"><span className="small-square"><Wallet size={21}/></span><Status invoice={invoice}/></div>
    <h2>{stage?.id === 'deposit' ? 'Kapora ödemesi' : stage ? 'Kalan ödeme' : 'Tahsilat tamamlandı'}</h2><p>{stage ? (invoice.mode === 'sandbox' ? 'Ödeme Stellar Testnet üzerinden Fystack Sandbox cüzdanına gider.' : 'Ödemeyi Stellar Testnet üzerinden tamamlayın.') : 'Kapora ve kalan ödeme Stellar Testnet üzerinde doğrulandı.'}</p>
    {stage && <><div className="due numeric"><Money value={stage.due} asset={invoice.asset}/></div>
      <button className="button primary full" disabled={Boolean(busy)} onClick={() => action(invoice.mode === 'demo' ? 'demo' : 'wallet')}>{busy === 'demo' || busy === 'wallet' ? 'Stellar işlemi bekleniyor…' : invoice.mode === 'demo' ? 'Örnek cüzdanla öde' : 'Freighter ile öde'} <ArrowRight size={17}/></button>
      {invoice.mode === 'demo' && <p className="hint">Örnek cüzdan gerçek Stellar Testnet XLM kullanır.</p>}
      <button className="button secondary full" onClick={() => setManual(!manual)} aria-expanded={manual}>Ödeme bilgileri <ChevronDown size={16}/></button>
      {manual && <div className="manual"><div><span>Alıcı adresi</span><code>{invoice.receiver}</code><button className="icon-button" onClick={() => copy(invoice.receiver)} aria-label="Alıcı adresini kopyala"><Copy size={16}/></button></div><div><span>Memo (ödeme referansı)</span><code>{stage.memo}</code><button className="icon-button" onClick={() => copy(stage.memo)} aria-label="Memo kopyala"><Copy size={16}/></button></div>
      <form onSubmit={event => { event.preventDefault(); action('hash'); }}><label>Stellar işlem kimliği<input placeholder="İşlem hash’i" value={txHash} onChange={e => setTxHash(e.target.value)} pattern="[a-fA-F0-9]{64}" required/></label><button className="button secondary" disabled={Boolean(busy)}>Doğrula</button></form></div>}
    </>}
    {error && <p className="warning" role="alert">{error}</p>}
    <div className="pay-actions"><button className="text-button" onClick={() => copy(location.href)}><Copy size={15}/> Linki kopyala</button><button className="text-button" disabled={Boolean(busy)} onClick={() => action('sync')}><RefreshCw size={15}/> {busy === 'sync' ? 'Kontrol ediliyor…' : 'Ödemeleri kontrol et'}</button></div>
  </section>
  <section className="panel receipts"><h2>İşlem makbuzları</h2>{invoice.payments.length ? <ul>{invoice.payments.map((payment, index) => <li key={`${payment.hash}-${index}`}><span>{stageTitle[payment.stage]}</span><strong><Money value={payment.amount} asset={invoice.asset}/></strong><Explorer hash={payment.hash}/></li>)}</ul> : <p>Onaylanan ödemeler burada görünecek.</p>}</section></div></div> : <p className={error ? 'warning' : 'empty-state'}>{error || 'Ödeme bağlantısı yükleniyor…'}</p>}
  </main></div>;
}

function App() {
  const [toast, setToast] = useState('');
  const timer = useRef();
  function notify(message) { clearTimeout(timer.current); setToast(message); timer.current = setTimeout(() => setToast(''), 3200); }
  const id = /^\/pay\/([^/]+)\/?$/.exec(location.pathname)?.[1];
  return <>{id ? <Payment id={id} notify={notify}/> : <Dashboard notify={notify}/>}<div className="toast-region" role="status">{toast && <div className="toast"><Check size={18}/>{toast}</div>}</div></>;
}

createRoot(document.getElementById('root')).render(<App/>);
