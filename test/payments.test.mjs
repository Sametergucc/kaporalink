import assert from 'node:assert/strict';
import test from 'node:test';

process.env.DB_PATH = ':memory:';
const { amountText, amountUnits, createInvoice, recordPayment, stageMemo, viewInvoice } = await import('../server/store.mjs');
const { matchPayment, usdcIssuer } = await import('../server/stellar.mjs');

test('tutarlar Stellar hassasiyetinde kayıpsız çevrilir', () => {
  assert.equal(amountUnits('3,0000001'), 30000001);
  assert.equal(amountText(30000001), '3.0000001');
  assert.ok(Number.isNaN(amountUnits('3.00000001')));
});

test('aşama, alıcı, varlık ve zincir başarısı doğrulanır, tekrarlar düşülür', async () => {
  const invoice = await createInvoice({ project: 'Test', client: 'Test', total: amountUnits(100), deposit: amountUnits(30),
    mode: 'sandbox', asset: 'USDC', receiver: 'fixture' });
  const operation = { id: '1', type: 'payment', to: invoice.receiver, asset_code: 'USDC', asset_issuer: usdcIssuer,
    amount: '30', created_at: new Date().toISOString() };
  const tx = { successful: true, memo_type: 'text', memo: stageMemo(invoice, 'deposit'), hash: 'deposit' };
  assert.equal(matchPayment(invoice, { ...operation, asset_issuer: 'other' }, tx), undefined);
  assert.equal(matchPayment(invoice, { ...operation, to: 'other' }, tx), undefined);
  assert.equal(matchPayment(invoice, operation, { ...tx, successful: false }), undefined);
  assert.equal(matchPayment(invoice, operation, { ...tx, memo: 'other' }), undefined);
  const payment = matchPayment(invoice, operation, tx);
  await recordPayment(invoice, payment.stage, payment);
  await recordPayment(invoice, payment.stage, payment);
  assert.equal((await viewInvoice(invoice)).status, 'balance');
  assert.equal((await viewInvoice(invoice)).due, amountUnits(70));
  assert.equal((await viewInvoice(invoice)).payments.length, 1);
  const balance = matchPayment(invoice, { ...operation, id: '2', amount: '70' },
    { ...tx, memo: stageMemo(invoice, 'balance'), hash: 'balance' });
  await recordPayment(invoice, balance.stage, balance);
  assert.equal((await viewInvoice(invoice)).status, 'paid');
  assert.equal((await viewInvoice(invoice)).due, 0);
});
