![grants_badge](./docs/grants_badge.png)

# Subscan Multisig UI - React

Subscan Multisig UI is a web Multisignature management tool. It's developed by the Subscan team.
Developers are free to use the codebase to extend functionalities and develop unique user experiences for their audiences.

The backend project stores historical calls can be found [here](https://github.com/itering/subscan-multisig-backend), and call data retrieved will be parsed and verified on the frontend.

This is a React-rewrite of previous Vue [implementation](https://github.com/itering/subscan-multisig-ui).

## Contents

- [Feature](#Feature)
- [Tutorial](#Tutorial)
- [Integration](#Integration)
- [QuickStart](#QuickStart)
  - [Requirement](#Requirement)
  - [Installation](#Install)
  - [Test](#Test)
- [Contributions](#Contributions)
- [LICENSE](#LICENSE)
- [Resource](#Resource)

## Feature

1. Create multi-signature account and send extrinsic
2. Manage multi-signature wallets and extrinsic
3. Support multiple networks that are based on Substrate development
4. User-friendly UI

## Tutorial

### Prerequisites

Choose **Connect Wallet**, then select polkadot.js, Talisman, or WalletConnect.
For WalletConnect, wait for the network to connect, scan the QR code with a compatible
Substrate wallet, and approve the selected network and accounts. The wallet signs
transactions; this application never stores private keys. WalletConnect support for
individual networks depends on the mobile wallet.

After a reload, select WalletConnect again to reuse an unexpired session for the
selected network. Changing networks requires a session authorized for that network.
Disconnecting removes the active session. Closing the QR dialog cancels pairing.

#### WalletConnect configuration

Copy `.env.example` to `.env.local` and set `VITE_WALLETCONNECT_PROJECT_ID` to a public
project ID from [Reown Dashboard](https://dashboard.reown.com/). This is a build-time
setting. Without it, extension wallets remain available and WalletConnect is disabled.

The Docker build accepts the same build argument. All deployment workflows read it
from the repository Actions variable `VITE_WALLETCONNECT_PROJECT_ID`. Subscan uses the
same project as SubGov's `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`; no API secret is needed.
Ensure the project's origin allowlist permits each deployed multisig origin. See the
[Reown relay documentation](https://docs.reown.com/cloud/relay) for matching rules.

### Manage multi-sig accounts

#### 1.Create/Add multi-sig accounts

- Click "Create Wallet"
  <p align="center">
    <img src="./docs/3_create_wallet.png" style="width:800px";>
  </p>
- Fill in the required form data for a multi-sig account. Click "Create" to proceed.

  \*Name: The name/label of this multi-signature account. It is stored locally on your computer only.

  \*Threshold: The minimum number of approved members required for each extrinsic to be executed. The minimum input value is 2.

  \*Members: Participating members of a multi-signature account. The minimum number is 2 and the maximum number is 100.

  <p align="center">
    <img src="./docs/4_add_members.png" style="width:800px";>
  </p>

#### 2.Manage multi-sig accounts

- View the members of multi-sig account
  <p align="left">
    Click
    <img src="./docs/btn_member.png" width="30px">
    to show/hide the members of the multi-sig account (include remark name, account, status)
  </p>

  \*Injected account: The account existing in the local polkadot.js extension can be used for signing.

  \*External account: The account that does not exist in the local polkadot.js extension and cannot be used for signing.

  <p align="center">
    <img src="./docs/5_view_members.png" style="width:800px";>
  </p>

- Manage multi-sig accounts
  <p align="left">
    1. Click
    <img src="./docs/btn_detail.png" width="30px">
    to enter multi-sig account details
  </p>

  <p align="center">
    <img src="./docs/6_enter_detail.png" style="width:800px";>
  </p>

  <p align="left">
    2. In the multi-sig account details, you can either edit the wallet name or delete the wallet by click the correspond icon.
  </p>

  <p align="center">
    <img src="./docs/7_account_ops.png" style="width:800px";>
  </p>

### Multi-sig transfer

#### 1.Perform a Multi-sig balance transfer

Click "Initiate extrinsic," enter the parameters, choose the submission method you want, click the corresponding button to submit

The member account that initiates the multi-sig transfer needs to hold a few token balance to pay for the network fees. Otherwise, the extrinsic will fail, and an error of "LiquidityRestrictions" will be raised.

  <p align="center">
    <img src="./docs/8_initial_extrinsic.png" style="width:800px";>
  </p>

#### 2.Authorize a multi-sig transfer

- <p align="left">
    As shown in the figure,
    <img src="./docs/btn_pending.png" width="30px">
    a red badge on the button indicates there is at least one pending transaction in this wallet.

  </p>

  <p align="center">
    <img src="./docs/9_pending.png" style="width:800px";>
  </p>

- Click to view the multi-signature account details. After confirming that the extrinsic call data is correct, click "Approve" and approve the extrinsic.

  \*For externally initiated extrinsics, call data may not be stored on the chain or in the database. Therefore, in the last "approved" extrinsic, you need to manually fill in the call data.

    <p align="center">
      <img src="./docs/10_approve.png" style="width:800px";>
    </p>

- When the number of approvals reaches the threshold, the extrinsic will be executed.
    <p align="center">
      <img src="./docs/11_progress.png" style="width:800px";>
    </p>

#### 3.Cancel multi-sig transfer

Only the initiator has the authority to cancel the multi-sig extrinsic. Click "Cancel" and sign the extrinsic to cancel.

  <p align="center">
    <img src="./docs/12_cancel.png" style="width:800px";>
  </p>

## Integration

### Add your own network in supported network list

#### 1.Write your network config file

All networks are configured in `src/config/chains` folder, You can take `polkadot.json` as an exmaple:

```
{
  "name": "polkadot",
  "displayName": "Polkadot",
  "rpc": "wss://rpc.polkadot.io",
  // Optional (Delete this line in PR!)
  "api": {
    "subql": "https://api.subquery.network/sq/itering/multisig-polkadot"
  },
  "logo": "/image/polkadot-button-mobile.png",
  // Optional (Delete this line in PR!)
  "explorerHostName": "polkadot",
  "themeColor": "#e6007a"
}
```

#### 2.Make a PR to submit your network

After completing the above json config file, you can place it under `src/config/chains`, and submit a PR targeting `master` branch, once it's approved, multisig APP will display your network in the list.

  <p align="center">
    <img src="./docs/13_select_network.png" style="width:800px";>
  </p>

#### 3.Deploy your own subquery endpoint (optional)

In order to support advanced features such as transaction history, you need to deploy your own [subquery](https://doc.subquery.network/) endpoint, and add it to the json file above.
You can fork from the [subscan multisig subquery repo](https://github.com/subscan-explorer/subscan-multisig-subql) and add support for your network.

## QuickStart

### Requirement

- Linux / Mac OSX
- Git
- yarn / npm
- Node 20 or newer

### Install

```bash
npm ci
npm run start:dev
```

### Release checks

```bash
npm run check
```

This runs ESLint, deterministic offline regression tests, TypeScript checking and
production build. The Docker build runs the same checks before producing an image.
CI uses Node 20 and does not request wallet permissions or submit transactions.

The interactive Cypress suites remain available with `npm run test:e2e`
and `npm run test:components`. They are not release-gate evidence. Real extension
signing and Ledger verification require a separate controlled testnet check.
Never inject a funded mnemonic into a production Vite build: `VITE_*` variables
are embedded in browser assets.

## Contributions

We welcome contributions of any kind. Issues labeled can be good (first) contributions.

## LICENSE

[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)

## Resource

- [ITERING] <https://github.com/itering>
