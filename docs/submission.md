# KaporaLink

**Track:** Stellar Payments with Fystack & Gaian

**Summary:** KaporaLink helps freelancers and small agencies collect a project deposit and its final balance from a single link. Clients see which installment is due and can open a Stellar receipt after each payment.

## One-minute demo

1. Create a collection for a project, set the total and deposit, and open the generated client link.
2. Pay the deposit. The link shows the deposit receipt and changes the amount due to the final balance.
3. Pay the balance. Open both receipts in Stellar Expert and show the paid status.
4. For the sponsored run, open the Fystack Sandbox connection check before recording the flow. Run `npm run demo:sandbox` to generate two testnet payments to the returned Fystack wallet. The client link printed by the command displays both receipts. Alternatively, sign and submit each payment from Freighter in the client view.

## What was verified

The standalone preview completed a 1 XLM invoice on Stellar Testnet in two transactions. These transactions used the local preview wallet.

| Milestone | Amount | Evidence |
| --- | ---: | --- |
| Deposit | 0.30 XLM | [Stellar Testnet transaction](https://stellar.expert/explorer/testnet/tx/8c251df2447459240cea87df24c7f21d056b37733e6a4270e449c8e32f04c0a5) |
| Final balance | 0.70 XLM | [Stellar Testnet transaction](https://stellar.expert/explorer/testnet/tx/9dbb881e7a439fc3e0d3d883c19246fb4fcd30dee7e91090ceab0c20728ccc63) |

## Implementation

- **Fystack Sandbox** provides the receiving address for the configured Stellar Testnet wallet and asset through its official SDK. A signed deposit webhook can trigger reconciliation.
- **Stellar Testnet and Horizon** execute and verify both numbered installments. Incoming operations are matched by destination account, asset issuer and stage memo. Replayed deposit events do not increase the invoice total paid.
- **React, Express and SQLite** provide the merchant dashboard, client payment link and persistent receipts. Freighter signs customer transactions on the Testnet path.

## Stellar Passport

The hackathon requires a GitHub-linked builder profile for each participant and a public repository linked on Stellar Passport. The organizer's workshop also lists a pitch deck and demo video. [Hackathon requirements](https://demo.stellarpassport.xyz/hackathons/build-your-bridge-hackathon) · [Organizer workshop](https://luma.com/7yrhg8nw)
