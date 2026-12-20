<p align="center">
  <img src="public/kaporalink-wordmark.webp" alt="KaporaLink" width="260">
</p>

# KaporaLink

**One payment link for a project deposit and the final balance.**

KaporaLink helps freelancers and small agencies collect both milestone payments on Stellar Testnet. Clients see what they owe on the same page throughout the project, and freelancers can open a Stellar receipt for each confirmed payment.

Built for the [Build Your Bridge Hackathon](https://demo.stellarpassport.xyz/hackathons/build-your-bridge-hackathon) · **Stellar Payments with Fystack & Gaian** track

**[Open KaporaLink on Vercel](https://kaporalink.vercel.app)** · **[Download the demo video (2:31, MP4)](https://raw.githubusercontent.com/Sametergucc/kaporalink/ebec09b/docs/kaporalink-demo.mp4)**

[Video timeline](#watch-the-demo) · [Verified transactions](#verified-testnet-payments) · [Run locally](#run-locally) · [Türkçe hızlı başlangıç](#türkçe-hızlı-başlangıç)

---

## The problem

Freelancers often collect a deposit before starting work and a final payment upon delivery. When payment requests and receipts live in separate messages, clients have to find the latest instructions and freelancers have to match each transfer to the right project stage.

| Where the workflow breaks | What KaporaLink gives you |
| --- | --- |
| Clients look through messages for the next payment request. | One reusable link shows the current amount due. |
| A freelancer has to identify which stage an incoming transfer pays for. | Each stage has its own Stellar memo. |
| Both sides need a record of what arrived. | Transaction receipts link directly to Stellar Expert. |

## How a payment link works

1. **Create the link.** Enter the project, client, total and deposit. In the personal dashboard, new links use the connected Stellar Testnet wallet. The Sandbox dashboard can use a deposit address retrieved from Fystack.
2. **Collect the deposit.** The client opens the link and sees the deposit amount. Once Stellar confirms enough matching payments to cover it, the page shows the deposit receipt and advances to the final balance.
3. **Collect the balance.** The client returns to the same link. When the balance is covered, the page shows **Paid in full** and displays the transaction receipts.

```mermaid
flowchart LR
    A["Create project link"] --> B["Deposit due"]
    B -->|"Deposit confirmed"| C["Final balance due"]
    C -->|"Balance confirmed"| D["Paid in full"]
    D --> E["Open Stellar receipts"]
```

---

## Watch the demo

[![KaporaLink demo video cover](docs/kaporalink-demo-preview.webp)](https://raw.githubusercontent.com/Sametergucc/kaporalink/ebec09b/docs/kaporalink-demo.mp4)

| Resource | Link |
| --- | --- |
| **Live application** | [kaporalink.vercel.app](https://kaporalink.vercel.app) |
| Interactive live demo | [Create a link and make both Testnet payments](https://kaporalink.vercel.app/panel/demo) |
| Completed live payment example | [Open the Fystack Sandbox invoice and both receipts](https://kaporalink.vercel.app/pay/9118eaa1ad2610cde2c40a35) |
| **2:31 product walkthrough** | [Download the MP4 with English narration and captions](https://raw.githubusercontent.com/Sametergucc/kaporalink/ebec09b/docs/kaporalink-demo.mp4) |
| English subtitle file | [SRT captions](docs/kaporalink-demo.en.srt) |
| Project presentation | [Pitch deck (PDF)](docs/kaporalink-pitch.pdf) |
| Hackathon submission materials | [Submission guide](docs/submission.md) |

| Time | What the video shows |
| --- | --- |
| 0:00–0:27 | The problem and how one payment link serves both stages |
| 0:27–0:45 | Two wallets opening separate dashboards |
| 0:45–0:57 | Retrieving and checking the Fystack Sandbox receiving address |
| 0:57–1:17 | Creating a 1.00 XLM project link with a 0.30 XLM deposit |
| 1:17–1:39 | The client opening the link and viewing deposit instructions |
| 1:39–2:05 | Verifying the deposit and collecting the 0.70 XLM balance |
| 2:05–2:31 | Both transaction receipts and the paid dashboard |

## Verified Testnet payments

The recorded demo used a test wallet to send two transfers to the deposit address returned by Fystack Sandbox. Both transfers were confirmed on Stellar Testnet.

| Milestone | Amount | Stellar ledger | Receipt |
| --- | ---: | ---: | --- |
| Deposit | 0.30 XLM | 6,354,098 | [View deposit on Stellar Expert](https://stellar.expert/explorer/testnet/tx/9401b5f47bd3b85cc067ff9c918a05808ac310ed8cfd65d7c1a5a864907505d6) |
| Final balance | 0.70 XLM | 6,354,100 | [View balance on Stellar Expert](https://stellar.expert/explorer/testnet/tx/c404ff80433311679fbabf31617194cbad980b3132955c78819d9dc8082c3ed2) |

A separate run also checked both incoming transfers in the Fystack Sandbox dashboard. [Sandbox verification record](docs/submission.md#sandbox-dashboard-verification)

---

## Why Stellar and Fystack

| Component | How KaporaLink uses it |
| --- | --- |
| **Stellar Testnet** | Executes payments in test XLM or configured test USDC. A distinct text memo identifies each payment stage. |
| **Fystack Sandbox** | The official SDK retrieves a deposit address for the configured Sandbox wallet and Stellar asset. |
| **Stellar Horizon** | Confirms successful payment operations and matches the recipient, asset, issuer for USDC, and memo before crediting an invoice. Each operation is recorded once. |
| **Varial (Freighter)** | Merchants sign a one-time sign-in message. Clients use the wallet extension to sign payment transactions. |
| **Stellar Expert** | Lets anyone verify the transactions referenced in the receipts. |

## Architecture

```mermaid
flowchart TD
    Merchant["Merchant dashboard"] --> UI["React + Vite"]
    Client["Client payment link"] --> UI
    UI <-->|"Sign-in or payment signature"| Wallet["Varial wallet"]
    UI --> API["Express API"]
    UI -->|"Submit signed payment"| Horizon["Stellar Horizon"]
    API <-->|"Sandbox deposit address"| Fystack["Fystack Sandbox SDK"]
    API -->|"Read confirmed transactions"| Horizon
    Horizon <--> Stellar["Stellar Testnet"]
    API --> Database[("Neon Postgres on Vercel / SQLite locally")]
```

Project names, client names, invoice terms and payment status are stored in Neon Postgres on Vercel and SQLite for local development. Stellar transactions carry the payment amount, asset, accounts and memo. The merchant dashboard is scoped to the signed-in wallet. The randomly generated client link is shareable and shows its invoice details to anyone who has the URL.

This MVP uses direct Stellar Testnet transfers. The freelancer requests the final balance through the link when the work is delivered.

---

## Run locally

Requires Node.js **22.15+** and npm.

```bash
git clone https://github.com/Sametergucc/kaporalink.git
cd kaporalink
npm ci
npm run build
npm start
```

Open the [local app](http://127.0.0.1:4173). Local data is stored in `.data/kaporalink.sqlite`.

| Try | How |
| --- | --- |
| **Quick demo** | Open the [Sandbox demo panel](http://127.0.0.1:4173/panel/demo). On a fresh install without Fystack credentials, open the sample invoice and choose **Pay with sample wallet** for each stage. The sample uses Stellar Testnet XLM funded by Friendbot. |
| **Personal dashboard** | Install [Varial (Freighter)](https://varialwallet.com/), select Stellar Testnet, and choose **Connect your wallet**. Activate your receiving account on Testnet. If you choose test USDC, open the matching trustline first. |

### Run the Fystack Sandbox walkthrough

1. Copy [`.env.example`](.env.example) to `.env`. Add your Fystack Sandbox HMAC API key and secret, wallet ID, and Stellar Testnet asset ID in `FYSTACK_API_KEY`, `FYSTACK_API_SECRET`, `FYSTACK_WALLET_ID` and `FYSTACK_STELLAR_ASSET_ID`. Use the XLM asset ID and set `FYSTACK_ASSET=XLM` for the script below.
2. Restart KaporaLink. Open **Connection → Check connection** in the **Sandbox demo panel** to see the receiving address. Activate an unfunded wallet with Friendbot if needed. [Fystack Testnet faucets](https://docs.fystack.io/testnet-faucets)
3. In a second terminal, run the walkthrough. It creates a 1.00 XLM link, sends both Testnet transfers and prints the payment URL and transaction receipts.

```bash
npm run demo:sandbox
```

If interrupted, resume with `npm run demo:sandbox -- <invoice-id>`. For a manual run, create a link with **Fystack Sandbox** as the payment destination, then sign each stage in Varial. Test USDC is available in the manual flow with matching trustlines on the receiving and paying wallets.

<details>
<summary>HTTPS and optional webhook configuration</summary>

The Vercel deployment uses a Neon database through `DATABASE_URL`. Set `ADMIN_TOKEN` and the Fystack Sandbox settings as server-side Vercel environment variables. Hosted wallet cookies require HTTPS automatically. Set `VITE_PUBLIC_SANDBOX_DEMO=true` and configure Fystack Sandbox XLM to enable the interactive demo at `/panel/demo`. Each browser has its own demo dashboard and can send up to 1 Testnet XLM per link using the built-in sample wallet. Operators sign in with their access key at `/panel/sandbox`.

For network access behind an HTTPS reverse proxy, set `HOST=0.0.0.0`, `COOKIE_SECURE=true` and a random `ADMIN_TOKEN` of at least 24 characters. The token protects access to the Sandbox operator panel.

To use the webhook, register `https://<your-app>/api/fystack/webhook` for `deposit.confirmed` in Fystack Sandbox. Set `FYSTACK_WEBHOOK_PUBLIC_KEY` to the webhook public key in hex. The server verifies the signed event and checks the payment against Stellar before recording it.

</details>

### Verification commands

```bash
npm test
npm run build
```

The tests cover payment amounts, matching and deduplication, and separation between wallet dashboards.

## Repository map

| Path | Contents |
| --- | --- |
| [`src/`](src/) | Landing page, wallet dashboards, payment page and receipts |
| [`server/`](server/) | API, wallet sign-in, database storage and Stellar reconciliation |
| [`api/`](api/) | Vercel Function entry point |
| [`scripts/`](scripts/) | Fystack Sandbox walkthrough |
| [`test/`](test/) | Payment and wallet-isolation tests |
| [`docs/`](docs/) | Demo, subtitles, pitch deck and transaction evidence |

UI references include [21st Orbit Hero](https://21st.dev/@floodesign/components/orbit-cards-hero), [21st Invoice History Table](https://21st.dev/@ziegfiroyt/components/settings64) and [Unslop](https://x.com/heydamir).

## Türkçe hızlı başlangıç

KaporaLink, freelancer ve küçük ajansların bir proje için kapora ile kalan ödemeyi aynı bağlantıdan almasını sağlar. Her ödemenin Stellar Testnet makbuzu bağlantıda görünür.

Node.js 22.15 veya daha yeni bir sürümle `npm ci`, `npm run build` ve `npm start` komutlarını çalıştır. [Yerel uygulamayı](http://127.0.0.1:4173) aç. Kendi panelin için **Connect your wallet**, eklentisiz örnek akış için **Sandbox demo panel** seçeneğini kullan.
