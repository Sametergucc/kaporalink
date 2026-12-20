import assert from 'node:assert/strict';

const base = `http://127.0.0.1:${Number(process.env.PORT || 4173)}`;
const resume = process.argv[2];
const token = process.env.ADMIN_TOKEN;

async function request(path, body) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${base}/api${path}`, { method: body === undefined ? 'GET' : 'POST',
    headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(80000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
  return result;
}

try {
  const config = await request('/config');
  if (!config.configured || config.fystackAsset !== 'XLM') {
    throw new Error('Çalışan KaporaLink sunucusu için Sandbox ayarlarını ve FYSTACK_ASSET=XLM değerini .env dosyasına ekleyip sunucuyu yeniden başlatın.');
  }
  const connection = await request('/fystack/check', { activate: true });
  console.log(`Fystack Sandbox → Stellar Testnet XLM: ${connection.address}`);
  const invoice = resume
    ? await request(`/pay/${resume}`)
    : await request('/invoices', { mode: 'sandbox', project: 'Brand identity design', client: 'Studio Norte', total: '1', deposit: '0.3' });
  assert.equal(invoice.receiver, connection.address, 'Tahsilat güncel Fystack Sandbox cüzdanına ait olmalı.');
  assert.equal(invoice.mode, 'sandbox');
  assert.equal(invoice.asset, 'XLM');
  console.log(`Ödeme sayfası: ${base}/pay/${invoice.id}`);
  console.log(`Kesinti olursa aynı tahsilatta devam edin: npm run demo:sandbox -- ${invoice.id}`);
  let state = invoice;
  for (const stage of ['deposit', 'balance']) {
    if (state.stages.find(item => item.id === stage)?.due) {
      state = await request(`/invoices/${invoice.id}/sandbox-demo`, { stage });
    }
    const milestone = state.stages.find(item => item.id === stage);
    assert.equal(milestone.due, 0, `${stage} işlemi zincirde tam olarak karşılanmalı.`);
    const receipts = state.payments.filter(payment => payment.stage === stage);
    for (const receipt of receipts) console.log(`${stage}: https://stellar.expert/explorer/testnet/tx/${receipt.hash}`);
  }
  assert.equal(state.status, 'paid');
  assert.equal(state.due, 0);
  console.log('Fystack Sandbox cüzdanına gelen kapora ve kalan ödeme Stellar Testnet üzerinde doğrulandı.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
