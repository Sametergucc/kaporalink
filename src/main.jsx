import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, CircleHelp, Copy,
  FileText, LayoutGrid, LockKeyhole, LogOut, Plus, RefreshCw, Search, Settings2, Wallet, X } from 'lucide-react';
import '@fontsource-variable/inter';
import '@fontsource-variable/newsreader';
import '@fontsource-variable/newsreader/wght-italic.css';
import './styles.css';
import { OrbitCardsHero } from './components/ui/orbit-cards-hero.jsx';
import { connectTestnetWallet, encodeWalletSignature } from './wallet.js';

const fmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 7 });
const money = value => fmt.format(value / 1e7);
const words = { deposit: 'Deposit due', balance: 'Balance due', paid: 'Paid' };
const stageTitle = { deposit: 'Deposit', balance: 'Final balance' };
const shortCode = id => `KL-${id.slice(0, 6).toUpperCase()}`;
const tokenKey = 'kaporalink-admin';
const demoPath = '/panel/demo';
const sandboxPath = '/panel/sandbox';
const configuredDemoId = import.meta.env.VITE_PUBLIC_DEMO_INVOICE_ID;
const publicDemoId = /^[a-f0-9]{24}$/.test(configuredDemoId || '') ? configuredDemoId : '';
const interactiveDemo = import.meta.env.VITE_PUBLIC_SANDBOX_DEMO === 'true';
const hasPublicDemo = interactiveDemo || Boolean(publicDemoId);

async function api(path, method = 'GET', body) {
  const headers = { Accept: 'application/json' };
  const token = sessionStorage.getItem(tokenKey);
  if (token && (path === '/invoices' || path === '/fystack/check')) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(70000) });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { status: res.status });
  return data;
}

function Brand() {
  return <span className="brand"><img className="brand-wordmark" src="/kaporalink-wordmark.webp" alt="KaporaLink" width="688" height="167"/></span>;
}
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
      <div><strong>{stageTitle[stage.id]}</strong><div className="stage-label">{!stage.due ? 'Received' : stage.received ? `${money(stage.due)} ${invoice.asset} left` : 'Pending'}</div></div>
      <span className="rail-amount"><Money value={stage.target} asset={invoice.asset}/></span>
    </div>)}
  </div>;
}

function Dialog({ title, onClose, children }) {
  const ref = useRef();
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} onCancel={onClose} onClick={event => { if (event.target === ref.current) onClose(); }}>
    <div className="dialog-content"><div className="dialog-title"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close"><X size={20}/></button></div>{children}</div>
  </dialog>;
}

function NewInvoice({ config, personal, guest, endpoint, onClose, onCreate }) {
  const [mode, setMode] = useState(config.configured ? 'sandbox' : 'demo');
  const [walletAsset, setWalletAsset] = useState('XLM');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const asset = guest ? 'XLM' : personal ? walletAsset : mode === 'demo' ? 'XLM' : config.fystackAsset;
  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError('');
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const body = guest ? fields : personal ? { ...fields, asset } : { ...fields, mode };
      onCreate(await api(endpoint, 'POST', body));
    }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <Dialog title="Create a payment link" onClose={onClose}><form onSubmit={submit} className="form">
    <label>Project name<input name="project" placeholder="Website design" defaultValue={guest ? 'Website design' : undefined} required minLength={2} maxLength={100} /></label>
    <label>Client name<input name="client" placeholder="Studio Norte" defaultValue={guest ? 'Studio Norte' : undefined} required minLength={2} maxLength={80}/></label>
    {!guest && (personal
      ? <label>Test asset<select value={walletAsset} onChange={event => setWalletAsset(event.target.value)}><option>XLM</option><option>USDC</option></select></label>
      : <label>Payment destination<select value={mode} onChange={event => setMode(event.target.value)}><option value="demo">Stellar Testnet · sample wallet</option><option value="sandbox" disabled={!config.configured}>Fystack Sandbox{config.configured ? '' : ' · setup required'}</option></select></label>)}
    <div className="fields"><label>Total ({asset})<input name="total" defaultValue={guest ? '1.00' : '100'} inputMode="decimal" required /></label><label>Deposit ({asset})<input name="deposit" defaultValue={guest ? '0.30' : '30'} inputMode="decimal" required /></label></div>
    {guest && <p>The demo sends up to 1 XLM per link to Fystack Sandbox on Stellar Testnet.</p>}
    {error && <p className="warning" role="alert">{error}</p>}
    <button className="button primary full" disabled={busy}>{busy ? 'Creating…' : 'Create payment link'} <ArrowRight size={17}/></button>
  </form></Dialog>;
}

function PanelGate({ error, onSubmit }) {
  return <div className="panel-gate">
    <a href="/" aria-label="KaporaLink home"><Brand/></a>
    <section className="panel gate-card">
      <span className="small-square"><LockKeyhole size={20}/></span>
      <h1>Sandbox operator access</h1>
      <p>Enter your access key to manage Fystack Sandbox payment links.</p>
      <form className="form" onSubmit={onSubmit}>
        <label>Panel access key<input name="token" type="password" autoComplete="current-password" required/></label>
        {error && <p className="warning" role="alert">{error}</p>}
        <button className="button primary">Open panel <ArrowRight size={17}/></button>
      </form>
      {hasPublicDemo && <a className="button secondary full" href={demoPath}>Try live demo <ArrowUpRight size={16}/></a>}
    </section>
    <a className="back" href="/"><ArrowLeft size={16}/> Back to home</a>
  </div>;
}

function WalletGate({ onConnect, error, busy }) {
  return <div className="panel-gate">
    <a href="/" aria-label="KaporaLink home"><Brand/></a>
    <section className="panel gate-card" aria-labelledby="wallet-heading">
      <span className="small-square"><Wallet size={21}/></span>
      <h1 id="wallet-heading">Connect your wallet</h1>
      <p>Sign in with your Stellar Testnet wallet to see your payment links. Your wallet only signs a sign-in message.</p>
      <button type="button" className="button primary full" disabled={busy} onClick={onConnect}>
        <Wallet size={17}/>{busy ? 'Waiting for wallet approval…' : 'Connect with Varial (Freighter)'}
      </button>
      {error && <p className="warning" role="alert">{error}</p>}
      <p className="wallet-instruction">Use the <a className="text-button" href="https://varialwallet.com/" target="_blank" rel="noreferrer">Varial Wallet</a> extension in your desktop browser.</p>
      <a className="button secondary full" href={demoPath}>{hasPublicDemo ? 'Try live demo' : 'Sandbox demo panel'} <ArrowUpRight size={16}/></a>
    </section>
    <a className="back" href="/"><ArrowLeft size={16}/> Back to home</a>
  </div>;
}

function WalletPanel({ notify }) {
  const [address, setAddress] = useState(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/wallet/session').then(data => setAddress(data.address)).catch(err => setError(err.message)).finally(() => setReady(true));
  }, []);

  async function connect() {
    setBusy(true);
    setError('');
    try {
      const { wallet, address: signer } = await connectTestnetWallet();
      const challenge = await api('/wallet/challenge', 'POST', { address: signer });
      const result = await wallet.signMessage(challenge.message, { address: signer, networkPassphrase: challenge.networkPassphrase });
      if (result.error || !result.signedMessage || result.signerAddress !== signer) throw new Error('The sign-in signature was declined.');
      const session = await api('/wallet/verify', 'POST', { signature: encodeWalletSignature(result.signedMessage) });
      setAddress(session.address);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function logout() {
    try {
      await api('/wallet/logout', 'POST', {});
      setAddress(null);
    } catch (err) { notify(err.message); }
  }

  if (!ready) return <p className="empty-state" role="status">Checking your session…</p>;
  if (!address) return <WalletGate error={error} busy={busy} onConnect={connect}/>;
  return <Dashboard address={address} notify={notify} onLogout={logout} onExpired={() => {
    setAddress(null);
    setError('Your session expired. Connect your wallet again.');
  }}/>;
}

function Dashboard({ notify, address, onLogout, onExpired, guest = false }) {
  const personal = Boolean(address);
  const endpoint = guest ? '/demo/invoices' : personal ? '/wallet/invoices' : '/invoices';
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
    if (!personal && !guest) api('/config').then(setConfig).catch(err => setError(err.message));
    load();
  }, []);
  async function load() {
    const submittedKey = !personal && !guest && sessionStorage.getItem(tokenKey);
    try { setInvoices(await api(endpoint)); setLocked(false); setError(''); }
    catch (err) {
      if (personal && err.status === 401) return onExpired();
      if (err.status === 401) {
        sessionStorage.removeItem(tokenKey);
        setInvoices(null);
      }
      setLocked(!guest && err.status === 401);
      setError(err.status === 401 ? (submittedKey ? 'The access key is invalid.' : '') : err.message);
    }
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
    && `${invoice.project} ${invoice.client} ${shortCode(invoice.id)}`.toLocaleLowerCase('en').includes(query.toLocaleLowerCase('en')));

  if (locked) return <PanelGate error={error} onSubmit={event => {
    event.preventDefault();
    sessionStorage.setItem(tokenKey, new FormData(event.currentTarget).get('token'));
    load();
  }}/>;

  return <div className="shell">
    <aside className="sidebar"><a href="/" className="identity" aria-label="KaporaLink home"><Brand/></a>
      <nav aria-label="Workspace"><p>Workspace</p>
        <button onClick={() => setMode('ledger')} className={mode === 'ledger' ? 'selected' : ''} aria-pressed={mode === 'ledger'}><LayoutGrid size={17}/> Payments</button>
        {!guest && <button onClick={() => setMode('settings')} className={mode === 'settings' ? 'selected' : ''} aria-pressed={mode === 'settings'}><Settings2 size={17}/> Connection</button>}
      </nav>
      <div className="sidebar-footer"><span className="small-square">{personal ? <Wallet size={18}/> : <CircleHelp size={18}/>}</span><div><strong>{personal ? 'Wallet connected' : guest || config.configured ? 'Fystack Sandbox' : 'Preview'}</strong><span>{personal ? `${address.slice(0, 7)}…${address.slice(-6)}` : 'Uses test assets'}</span></div></div>
    </aside>
    <div className="workspace"><header className="topbar"><span className="crumb"><span>{personal ? 'Wallet dashboard' : 'Sandbox demo panel'}</span> / <strong>{mode === 'ledger' ? 'Payments' : 'Connection'}</strong></span><div className="topbar-actions"><Network/>{(personal || config.protected) && <button className="icon-button" aria-label="Sign out" onClick={personal ? onLogout : () => { sessionStorage.removeItem(tokenKey); location.assign('/'); }}><LogOut size={18}/></button>}</div></header>
    <main className="container">
    {mode === 'settings' ? <><div className="page-heading"><div><h1>Connection</h1><p>View the wallet used to receive Stellar Testnet payments.</p></div></div>
      {personal ? <section className="panel integration"><span className="small-square"><Wallet size={22}/></span><h2>Connected wallet</h2><p>Payments from links you create here go directly to this Stellar Testnet address.</p><code>{address}</code><button className="button secondary" onClick={onLogout}>Switch wallet</button></section>
      : <section className="panel integration"><span className="small-square"><Wallet size={22}/></span><h2>Fystack Sandbox</h2><p>{config.configured ? 'Verify the wallet address returned by Fystack and confirm that it is active on Stellar Testnet.' : 'Add your Sandbox credentials to the server’s .env file and restart the app.'}</p><button className="button primary" onClick={check} disabled={!config.configured || checking}><RefreshCw size={16}/>{checking ? 'Checking…' : 'Check connection'}</button>
        {connection?.error && <p className="warning" role="alert">{connection.error}</p>}
        {connection?.address && <p className="success"><Check size={17}/> Stellar Testnet · {connection.asset}<code>{connection.address}</code></p>}
      </section>}</> : <>
      <div className="page-heading"><div><h1>{guest ? 'Live payments demo' : 'Payments'}</h1><p>{guest ? 'Create a link, then use the sample wallet to pay the deposit and final balance.' : 'Track the deposit and final payment from one link.'}</p></div><button disabled={!invoices} className="button primary" onClick={() => setModal(true)}><Plus size={19}/> New payment link</button></div>
        {error && <p className="warning" role="alert">{error} <button className="text-button" onClick={load}>Try again</button></p>}
        <section className="feature">
          <div className="feature-main"><span className="feature-kicker"><ArrowDownLeft size={16}/> {featured ? 'Featured payment link' : 'First payment link'}</span><h2>{featured?.project || 'Create a payment link'}</h2><p>{featured ? `${featured.client} · ${shortCode(featured.id)}` : 'Send your client one link for both payments.'}</p>
          {featured ? <a className="button feature-button" href={`/pay/${featured.id}`}>Open payment link <ArrowUpRight size={17}/></a> : <button className="button feature-button" onClick={() => setModal(true)} disabled={!invoices}>Create a payment link <ArrowRight size={17}/></button>}</div>
          <div className="feature-detail">{featured ? <><div className="feature-total"><span>Total amount</span><strong><Money value={featured.total} asset={featured.asset}/></strong></div><Rail invoice={featured} hero/></> : <div className="empty-feature"><FileText size={44}/></div>}</div>
        </section>
        <div className="stats">{[['Payment links', rows.length], ['Awaiting payment', rows.filter(row => row.status !== 'paid').length], ['Completed', rows.filter(row => row.status === 'paid').length]].map(([label, count]) => <div className="panel stat" key={label}><span>{label}</span><strong>{invoices ? count : '—'}</strong></div>)}</div>
        <section className="panel ledger"><div className="ledger-header"><h2>Payment links</h2><div className="ledger-actions"><label className="search"><Search size={16}/><input aria-label="Search projects or clients" placeholder="Search projects or clients" value={query} onChange={e => setQuery(e.target.value)}/></label><label className="select"><select aria-label="Payment status" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option><option value="open">Open</option><option value="paid">Paid</option></select><ChevronDown size={15}/></label></div></div>
          <div className="table-scroll"><table><thead><tr><th>Project</th><th>Status</th><th className="align-right">Total</th><th className="align-right">Remaining</th><th><span className="sr-only">Connection</span></th></tr></thead><tbody>
            {visible.map(invoice => <tr key={invoice.id}><td><a className="row-name" href={`/pay/${invoice.id}`}><span className="small-square"><FileText size={17}/></span><span><strong>{invoice.project}</strong><small>{invoice.client} · {shortCode(invoice.id)}</small></span></a></td><td><Status invoice={invoice}/></td><td className="align-right numeric"><Money value={invoice.total} asset={invoice.asset}/></td><td className="align-right numeric"><Money value={invoice.due} asset={invoice.asset}/></td><td><a className="icon-button" aria-label={`${invoice.project} payment link`} href={`/pay/${invoice.id}`}><ArrowUpRight size={17}/></a></td></tr>)}
          </tbody></table></div>{!visible.length && <p className="empty-state">{invoices ? 'No payment links to show.' : 'Loading payment links…'}</p>}
        </section>
    </>}
    </main></div>
    {modal && <NewInvoice config={config} personal={personal} guest={guest} endpoint={endpoint} onClose={() => setModal(false)} onCreate={invoice => { setInvoices([invoice, ...rows]); setModal(false); notify('Payment link created'); location.href = `/pay/${invoice.id}`; }}/>}
  </div>;
}

function Payment({ id, notify, publicDemo }) {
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
  const guestInvoice = invoice?.mode === 'sandbox-demo';
  const fystackInvoice = guestInvoice || invoice?.mode === 'sandbox';
  const useSampleWallet = invoice?.sampleWallet || invoice?.mode === 'demo';
  const backHref = guestInvoice ? demoPath : publicDemo ? '/' : invoice && invoice.mode !== 'wallet' ? sandboxPath : '/panel';
  const payLabel = guestInvoice && useSampleWallet ? `Pay ${stage?.id === 'deposit' ? 'deposit' : 'balance'} with test wallet`
    : useSampleWallet ? 'Pay with sample wallet' : 'Pay with Varial (Freighter)';
  async function copy(value) {
    try { await navigator.clipboard.writeText(value); notify('Copied to clipboard'); }
    catch { setError('Clipboard access failed. Select the text to copy it.'); }
  }
  async function action(kind) {
    setBusy(kind); setError('');
    try {
      if (kind === 'wallet') {
        const { wallet, address } = await connectTestnetWallet();
        const tx = await api(`/pay/${id}/prepare`, 'POST', { stage: stage.id, address });
        const signature = await wallet.signTransaction(tx.xdr, { networkPassphrase: tx.networkPassphrase, address });
        if (signature.error || !signature.signedTxXdr) throw new Error('The transaction was not signed.');
        const response = await fetch('https://horizon-testnet.stellar.org/transactions', { method: 'POST', body: new URLSearchParams({ tx: signature.signedTxXdr }), signal: AbortSignal.timeout(25000) });
        const result = await response.json();
        if (!response.ok) throw new Error(`The Stellar transaction failed${result.extras?.result_codes?.operations?.[0] ? ` (${result.extras.result_codes.operations[0]})` : ''}.`);
        setInvoice(await api(`/pay/${id}/sync`, 'POST', { hash: result.hash }));
      } else {
        const updated = await api(`/pay/${id}/${kind === 'demo' ? 'demo' : 'sync'}`, 'POST', kind === 'demo' ? { stage: stage.id } : kind === 'hash' ? { hash: txHash.trim() } : {});
        setInvoice(updated);
        if (kind === 'hash' && !updated.payments.some(payment => payment.hash === txHash.trim().toLowerCase())) {
          throw new Error('The transaction did not match this link’s recipient, asset, or payment reference.');
        }
      }
      notify(kind === 'sync' ? 'Stellar payments refreshed' : 'Payment checked');
    } catch (err) { setError(err.message); }
    finally { setBusy(''); }
  }
  return <div className="pay-page"><header className="pay-header"><a href="/" aria-label="KaporaLink home"><Brand/></a><Network/></header>
  <main className="pay-wrap"><a className="back" href={backHref}><ArrowLeft size={16}/> {guestInvoice ? 'Back to demo dashboard' : publicDemo ? 'Back to home' : 'Dashboard'}</a>
  {invoice ? <div className="pay-grid"><section className="pay-summary feature"><span className="feature-kicker"><FileText size={17}/> {shortCode(invoice.id)}</span><h1>{invoice.project}</h1><p>{invoice.client}</p><div className="pay-total"><span>Total</span><strong><Money value={invoice.total} asset={invoice.asset}/></strong></div><Rail invoice={invoice} hero/></section>
  <div className="pay-right"><section className="panel pay-card"><div className="pay-card-top"><span className="small-square"><Wallet size={21}/></span><Status invoice={invoice}/></div>
    <h2>{stage?.id === 'deposit' ? 'Project deposit' : stage ? 'Final balance' : 'Paid in full'}</h2><p>{stage ? (fystackInvoice ? 'This payment goes to a Fystack Sandbox wallet on Stellar Testnet.' : 'Send this payment on Stellar Testnet.') : fystackInvoice ? 'Both payments reached the Fystack Sandbox wallet on Stellar Testnet.' : 'Both payments were confirmed on Stellar Testnet.'}</p>
    {stage && <><div className="due numeric"><Money value={stage.due} asset={invoice.asset}/></div>
      <button className="button primary full" disabled={Boolean(busy)} onClick={() => action(useSampleWallet ? 'demo' : 'wallet')}>{busy === 'demo' || busy === 'wallet' ? 'Waiting for Stellar confirmation…' : payLabel} <ArrowRight size={17}/></button>
      {useSampleWallet && <p className="hint">The sample wallet sends XLM on Stellar Testnet.</p>}
      <button className="button secondary full" onClick={() => setManual(!manual)} aria-expanded={manual}>Payment details <ChevronDown size={16}/></button>
      {manual && <div className="manual"><div><span>Recipient address</span><code>{invoice.receiver}</code><button className="icon-button" onClick={() => copy(invoice.receiver)} aria-label="Copy recipient address"><Copy size={16}/></button></div><div><span>Memo (payment reference)</span><code>{stage.memo}</code><button className="icon-button" onClick={() => copy(stage.memo)} aria-label="Copy memo"><Copy size={16}/></button></div>
      <form onSubmit={event => { event.preventDefault(); action('hash'); }}><label>Stellar transaction ID<input placeholder="Transaction hash" value={txHash} onChange={e => setTxHash(e.target.value)} pattern="[a-fA-F0-9]{64}" required/></label><button className="button secondary" disabled={Boolean(busy)}>Verify</button></form></div>}
    </>}
    {error && <p className="warning" role="alert">{error}</p>}
    <div className="pay-actions"><button className="text-button" onClick={() => copy(location.href)}><Copy size={15}/> Copy link</button>{(!publicDemo || stage) && <button className="text-button" disabled={Boolean(busy)} onClick={() => action('sync')}><RefreshCw size={15}/> {busy === 'sync' ? 'Checking…' : 'Check for payments'}</button>}</div>
  </section>
  <section className="panel receipts"><h2>Transaction receipts</h2>{invoice.payments.length ? <ul>{invoice.payments.map((payment, index) => <li key={`${payment.hash}-${index}`}><span>{stageTitle[payment.stage]}</span><strong><Money value={payment.amount} asset={invoice.asset}/></strong><Explorer hash={payment.hash}/></li>)}</ul> : <p>Confirmed payments will appear here.</p>}</section></div></div> : <p className={error ? 'warning' : 'empty-state'}>{error || 'Loading payment link…'}</p>}
  </main></div>;
}

function App() {
  const [toast, setToast] = useState('');
  const timer = useRef();
  function notify(message) { clearTimeout(timer.current); setToast(message); timer.current = setTimeout(() => setToast(''), 3200); }
  const demo = /^\/panel\/demo\/?$/.test(location.pathname);
  const guest = demo && interactiveDemo;
  const id = demo && !guest ? publicDemoId : /^\/pay\/([^/]+)\/?$/.exec(location.pathname)?.[1];
  const publicDemo = Boolean(publicDemoId) && id === publicDemoId;
  const panel = /^\/panel\/?$/.test(location.pathname);
  const sandbox = /^\/panel\/sandbox\/?$/.test(location.pathname) || (demo && !hasPublicDemo);
  useEffect(() => {
    document.title = publicDemo || guest ? 'Live demo · KaporaLink' : id ? 'Payment link · KaporaLink' : panel || sandbox ? 'Payments · KaporaLink' : 'KaporaLink · Deposits and final payments in one link';
  }, [id, publicDemo, guest, panel, sandbox]);
  return <>{id ? <Payment id={id} publicDemo={publicDemo} notify={notify}/> : sandbox || guest ? <Dashboard guest={guest} notify={notify}/> : panel ? <WalletPanel notify={notify}/> : <OrbitCardsHero brand={<Brand/>} demoHref={hasPublicDemo ? demoPath : undefined}/>}<div className="toast-region" role="status">{toast && <div className="toast"><Check size={18}/>{toast}</div>}</div></>;
}

createRoot(document.getElementById('root')).render(<App/>);
