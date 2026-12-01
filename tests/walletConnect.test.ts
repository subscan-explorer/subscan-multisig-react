import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeAddress } from '@polkadot/util-crypto';
import type { SignerPayloadJSON } from '@polkadot/types/types';
import type { SessionTypes } from '@walletconnect/types';
import { sessionAccounts, walletConnectChain, walletConnectSigner } from '../src/wallets/walletConnectSession';
import { WalletConnection } from '../src/wallets/connection';
import type { Injected } from '@polkadot/extension-inject/types';

const genesis = `0x${'12'.repeat(32)}`;
const otherGenesis = `0x${'34'.repeat(32)}`;
const alice = encodeAddress(new Uint8Array(32).fill(1));
const chainId = walletConnectChain(genesis);
const session = () =>
  ({
    topic: 'test-session',
    expiry: Math.floor(Date.now() / 1000) + 600,
    namespaces: {
      polkadot: {
        accounts: [`${chainId}:${alice}`, `${walletConnectChain(otherGenesis)}:${alice}`],
        methods: ['polkadot_signTransaction'],
        events: [],
      },
    },
  } as unknown as SessionTypes.Struct);
const payload = {
  address: encodeAddress(new Uint8Array(32).fill(1), 0),
  genesisHash: genesis,
  method: '0x1234',
} as SignerPayloadJSON;

test('chain identifiers and approved accounts are scoped to the selected genesis hash', () => {
  assert.equal(chainId, `polkadot:${'12'.repeat(16)}`);
  assert.throws(() => walletConnectChain('0x1234'));
  assert.deepEqual(
    sessionAccounts(session(), genesis).map((account) => account.address),
    [alice]
  );
  const expired = { ...session(), expiry: 0 };
  assert.deepEqual(sessionAccounts(expired, genesis), []);
  const missingMethod = session();
  missingMethod.namespaces.polkadot.methods = [];
  assert.deepEqual(sessionAccounts(missingMethod, genesis), []);
  const invalid = session();
  invalid.namespaces.polkadot.accounts = [`${chainId}:invalid`];
  assert.deepEqual(sessionAccounts(invalid, genesis), []);
  assert.deepEqual(
    sessionAccounts({ ...session(), namespaces: { [chainId]: session().namespaces.polkadot } }, genesis).map(
      (a) => a.address
    ),
    [alice]
  );
});

test('signing preserves the transaction payload and accepts an authorized public key with a different SS58 prefix', async () => {
  const requests: unknown[] = [];
  const signer = walletConnectSigner(
    {
      request: async (request: unknown) => {
        requests.push(request);
        return { signature: '0x1234' };
      },
    } as Parameters<typeof walletConnectSigner>[0],
    session,
    genesis
  );
  assert.deepEqual(await signer.signPayload!(payload), { id: 1, signature: '0x1234' });
  assert.deepEqual(requests, [
    {
      topic: 'test-session',
      chainId,
      request: {
        method: 'polkadot_signTransaction',
        params: { address: payload.address, transactionPayload: payload },
      },
    },
  ]);
  await assert.rejects(signer.signPayload!({ ...payload, genesisHash: otherGenesis }), /Reconnect/);
  await assert.rejects(
    signer.signPayload!({ ...payload, address: encodeAddress(new Uint8Array(32).fill(2)) }),
    /authorized/
  );
  assert.equal(requests.length, 1);
});

test('revoked accounts, expired sessions and disconnection during signing cannot yield a usable signature', async () => {
  for (const revoke of [
    (current: SessionTypes.Struct) => {
      current.namespaces.polkadot.accounts = [];
      return current;
    },
    (current: SessionTypes.Struct) => {
      current.expiry = 0;
      return current;
    },
    () => undefined,
  ]) {
    let current: SessionTypes.Struct | undefined = session();
    const signer = walletConnectSigner(
      {
        request: async () => {
          current = revoke(current!);
          return { signature: '0x1234' };
        },
      } as Parameters<typeof walletConnectSigner>[0],
      () => current,
      genesis
    );
    await assert.rejects(signer.signPayload!(payload), /authorized|Reconnect/);
  }
});

test('disconnect aborts pairing and remote deletion cannot disconnect a newer wallet', async () => {
  const states: unknown[] = [];
  const connection = new WalletConnection((state) => states.push(state));
  let firstSignal!: AbortSignal;
  let remoteDelete!: () => void;
  const extension = { accounts: { get: async () => [], subscribe: () => () => {} }, signer: {} } as Injected;
  await connection.connect('walletconnect', async (signal, onDisconnect) => {
    firstSignal = signal;
    remoteDelete = onDisconnect;
    return extension;
  });
  await connection.connect('talisman', async () => extension);
  assert.equal(firstSignal.aborted, true);
  remoteDelete();
  assert.equal((states.at(-1) as { source: string }).source, 'talisman');
  await connection.connect('walletconnect', async (_signal, onDisconnect) => {
    remoteDelete = onDisconnect;
    return extension;
  });
  remoteDelete();
  assert.equal(states.at(-1), null);
});
