export async function connectTestnetWallet() {
  const wallet = await import('@stellar/freighter-api');
  if (!(await wallet.isConnected()).isConnected) {
    throw new Error('Varial (Freighter) was not found. Open this page in a browser with the extension installed.');
  }
  const access = await wallet.requestAccess();
  if (access.error || !access.address) throw new Error('The wallet connection was declined.');
  const network = await wallet.getNetwork();
  if (network.error || network.network !== 'TESTNET') throw new Error('Switch your wallet to Stellar Testnet.');
  return { wallet, address: access.address };
}

export function encodeWalletSignature(signature) {
  if (typeof signature === 'string') return signature;
  return btoa(String.fromCharCode(...signature));
}
