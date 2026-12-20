# KaporaLink

**Track:** Stellar Payments with Fystack & Gaian

**Summary:** KaporaLink helps freelancers and small agencies collect a project deposit and its final balance from a single link. Clients see which installment is due and can open a Stellar receipt after each payment.

[Live app on Vercel](https://kaporalink.vercel.app) · [Demo video with English narration and captions (2:31, MP4)](https://raw.githubusercontent.com/Sametergucc/kaporalink/codex/kaporalink/docs/kaporalink-demo.mp4) · [English captions (SRT)](kaporalink-demo.en.srt) · [Pitch deck (PDF)](kaporalink-pitch.pdf)

[Try the public Fystack Sandbox demo](https://kaporalink.vercel.app/panel/demo) to create a payment link, pay the deposit and final balance with the sample wallet, and open both Stellar Testnet receipts. [Open an already completed example](https://kaporalink.vercel.app/pay/9118eaa1ad2610cde2c40a35).

The demo shows wallet-specific dashboards, a connection check against Fystack Sandbox, and a client link that advances from deposit due to balance due to paid. The recorded payments are [0.30 XLM for the deposit](https://stellar.expert/explorer/testnet/tx/9401b5f47bd3b85cc067ff9c918a05808ac310ed8cfd65d7c1a5a864907505d6) and [0.70 XLM for the balance](https://stellar.expert/explorer/testnet/tx/c404ff80433311679fbabf31617194cbad980b3132955c78819d9dc8082c3ed2).

## Live walkthrough

1. Create a collection for a project, set the total and deposit, and open the generated client link.
2. Pay the deposit. The link shows the deposit receipt and changes the amount due to the final balance.
3. Pay the balance. Open both receipts in Stellar Expert and show the paid status.
4. For the sponsored run, open the Fystack Sandbox connection check before recording the flow. Run `npm run demo:sandbox` to generate two testnet payments to the returned Fystack wallet. The client link printed by the command displays both receipts. Alternatively, sign and submit each payment from Freighter in the client view.

## Sandbox dashboard verification

KaporaLink fetched the receiving address from the Fystack Sandbox API and created a 1.00 XLM invoice on Stellar Testnet. The deposit left 0.70 XLM due. The second payment closed the invoice and produced the second receipt. The Fystack Sandbox transaction history showed both incoming transfers as confirmed.

| Milestone | Amount | Stellar ledger | Evidence |
| --- | ---: | ---: | --- |
| Deposit | 0.30 XLM | 6,353,698 | [Stellar Testnet transaction](https://stellar.expert/explorer/testnet/tx/4f987dc5b14fed3376258064adfb5864f7181b2a43fd9c68948d7a39544b86b0) |
| Final balance | 0.70 XLM | 6,353,699 | [Stellar Testnet transaction](https://stellar.expert/explorer/testnet/tx/0ba0041c74fc7e8fe5b1d3008930a6910304b9c1aa24fbb9c38d8236267bf8a5) |

Horizon confirmed the asset, destination and independent milestone memo for both payments. Repeating the balance request kept the invoice paid with exactly two receipts. This run verified the deposit address API, confirmed Stellar payments and the Fystack deposit history. The optional webhook delivery requires a public callback URL.

## Implementation

- **Fystack Sandbox** provides the receiving address for the configured Stellar Testnet wallet and asset through its official SDK. A signed deposit webhook can trigger reconciliation.
- **Stellar Testnet and Horizon** execute and verify the two payments. Incoming operations are matched by destination account, asset issuer and stage memo. Replayed deposit events do not increase the invoice total paid.
- **React and Express** provide the merchant dashboard and client payment link. Receipts are stored in Neon Postgres on Vercel and SQLite locally. Freighter signs customer transactions on Testnet.

## Stellar Passport

The hackathon requires a GitHub-linked builder profile for each participant and a public repository linked on Stellar Passport. The organizer's workshop also lists a pitch deck and demo video. [Hackathon requirements](https://demo.stellarpassport.xyz/hackathons/build-your-bridge-hackathon) · [Organizer workshop](https://luma.com/7yrhg8nw)
