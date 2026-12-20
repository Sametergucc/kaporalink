# KaporaLink

**Track:** Stellar Payments with Fystack & Gaian

**Summary:** KaporaLink helps freelancers and small agencies collect a project deposit and its final balance from a single link. Clients see which installment is due and can open a Stellar receipt after each payment.

[Pitch deck (PDF)](kaporalink-pitch.pdf) · [Demo walkthrough (MP4)](https://raw.githubusercontent.com/Sametergucc/kaporalink/codex/kaporalink/docs/kaporalink-demo.mp4)

## One-minute demo

1. Create a collection for a project, set the total and deposit, and open the generated client link.
2. Pay the deposit. The link shows the deposit receipt and changes the amount due to the final balance.
3. Pay the balance. Open both receipts in Stellar Expert and show the paid status.
4. For the sponsored run, open the Fystack Sandbox connection check before recording the flow. Run `npm run demo:sandbox` to generate two testnet payments to the returned Fystack wallet. The client link printed by the command displays both receipts. Alternatively, sign and submit each payment from Freighter in the client view.

## Verified Fystack Sandbox run

KaporaLink fetched the receiving address from the Fystack Sandbox API and created a 1.00 XLM invoice on Stellar Testnet. The deposit left 0.70 XLM due. The second payment closed the invoice and produced the second receipt. The Fystack Sandbox transaction history showed both incoming transfers as confirmed.

| Milestone | Amount | Stellar ledger | Evidence |
| --- | ---: | ---: | --- |
| Deposit | 0.30 XLM | 6,353,698 | [Stellar Testnet transaction](https://stellar.expert/explorer/testnet/tx/4f987dc5b14fed3376258064adfb5864f7181b2a43fd9c68948d7a39544b86b0) |
| Final balance | 0.70 XLM | 6,353,699 | [Stellar Testnet transaction](https://stellar.expert/explorer/testnet/tx/0ba0041c74fc7e8fe5b1d3008930a6910304b9c1aa24fbb9c38d8236267bf8a5) |

Horizon confirmed the asset, destination and independent milestone memo for both payments. Repeating the balance request kept the invoice paid with exactly two receipts. This run verified the deposit address API, confirmed Stellar payments and the Fystack deposit history. The optional webhook delivery requires a public callback URL.

## Implementation

- **Fystack Sandbox** provides the receiving address for the configured Stellar Testnet wallet and asset through its official SDK. A signed deposit webhook can trigger reconciliation.
- **Stellar Testnet and Horizon** execute and verify the two payments. Incoming operations are matched by destination account, asset issuer and stage memo. Replayed deposit events do not increase the invoice total paid.
- **React, Express and SQLite** provide the merchant dashboard, client payment link and persistent receipts. Freighter signs customer transactions on the Testnet path.

## Stellar Passport

The hackathon requires a GitHub-linked builder profile for each participant and a public repository linked on Stellar Passport. The organizer's workshop also lists a pitch deck and demo video. [Hackathon requirements](https://demo.stellarpassport.xyz/hackathons/build-your-bridge-hackathon) · [Organizer workshop](https://luma.com/7yrhg8nw)
