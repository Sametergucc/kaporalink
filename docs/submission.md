# KaporaLink

**Track:** Stellar Payments with Fystack & Gaian

**Summary:** KaporaLink helps freelancers and small agencies collect a project deposit and its final balance from a single link. Clients see which installment is due and can open a Stellar receipt after each payment.

[Pitch deck (PDF)](kaporalink-pitch.pdf) · [Demo walkthrough (MP4)](https://raw.githubusercontent.com/Sametergucc/kaporalink/codex/kaporalink/docs/kaporalink-demo.mp4)

## One-minute demo

1. Create a collection for a project, set the total and deposit, and open the generated client link.
2. Pay the deposit. The link shows the deposit receipt and changes the amount due to the final balance.
3. Pay the balance. Open both receipts in Stellar Expert and show the paid status.
4. For the sponsored run, open the Fystack Sandbox connection check before recording the flow. Run `npm run demo:sandbox` to generate two testnet payments to the returned Fystack wallet. The client link printed by the command displays both receipts. Alternatively, sign and submit each payment from Freighter in the client view.

## What was verified

The standalone preview video follows a 100 XLM invoice on Stellar Testnet. These transactions used the local preview wallet.

| Milestone | Amount | Evidence |
| --- | ---: | --- |
| Deposit | 30 XLM | [Stellar Testnet transaction](https://stellar.expert/explorer/testnet/tx/027ade4c515d64d03de2a680f75cb1cabd48b80733912446daf2bc7962daa03b) |
| Final balance | 70 XLM | [Stellar Testnet transaction](https://stellar.expert/explorer/testnet/tx/96791f78a4dd4f50d3903d34985c6174677d19f8293d1e8339bc11666259166c) |

## Implementation

- **Fystack Sandbox** provides the receiving address for the configured Stellar Testnet wallet and asset through its official SDK. A signed deposit webhook can trigger reconciliation.
- **Stellar Testnet and Horizon** execute and verify both numbered installments. Incoming operations are matched by destination account, asset issuer and stage memo. Replayed deposit events do not increase the invoice total paid.
- **React, Express and SQLite** provide the merchant dashboard, client payment link and persistent receipts. Freighter signs customer transactions on the Testnet path.

## Stellar Passport

The hackathon requires a GitHub-linked builder profile for each participant and a public repository linked on Stellar Passport. The organizer's workshop also lists a pitch deck and demo video. [Hackathon requirements](https://demo.stellarpassport.xyz/hackathons/build-your-bridge-hackathon) · [Organizer workshop](https://luma.com/7yrhg8nw)
