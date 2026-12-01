import type { InjectedAccount } from '@polkadot/extension-inject/types';
import type { Signer, SignerPayloadJSON } from '@polkadot/types/types';
import { u8aEq } from '@polkadot/util';
import { decodeAddress } from '@polkadot/util-crypto';
import type SignClient from '@walletconnect/sign-client';
import type { SessionTypes } from '@walletconnect/types';

export function walletConnectChain(genesisHash: string): string {
  if (!/^0x[0-9a-f]{64}$/i.test(genesisHash)) throw new Error('Invalid chain genesis hash');
  return `polkadot:${genesisHash.slice(2, 34).toLowerCase()}`;
}

export function sessionAccounts(session: SessionTypes.Struct, genesisHash: string): InjectedAccount[] {
  if (session.expiry <= Date.now() / 1000) return [];
  const chainId = walletConnectChain(genesisHash);
  const accounts = Object.entries(session.namespaces)
    .filter(
      ([key, namespace]) =>
        (key === 'polkadot' || key === chainId) && namespace.methods.includes('polkadot_signTransaction')
    )
    .flatMap(([, namespace]) => namespace.accounts)
    .filter((account) => account.startsWith(`${chainId}:`))
    .map((account) => account.slice(chainId.length + 1));
  return [...new Set(accounts)].flatMap((address) => {
    try {
      if (decodeAddress(address).length !== 32) return [];
      return [{ address, genesisHash, name: 'WalletConnect' }];
    } catch {
      return [];
    }
  });
}

/** Check live authorization both before requesting and after the wallet responds. */
export function walletConnectSigner(
  client: Pick<SignClient, 'request'>,
  getSession: () => SessionTypes.Struct | undefined,
  genesisHash: string
): Signer {
  let id = 0;
  const authorized = (payload: SignerPayloadJSON) => {
    const session = getSession();
    if (!session || payload.genesisHash.toLowerCase() !== genesisHash.toLowerCase()) {
      throw new Error('Reconnect WalletConnect to the selected network');
    }
    const approved = sessionAccounts(session, genesisHash).some(({ address }) =>
      u8aEq(decodeAddress(address), decodeAddress(payload.address))
    );
    if (!approved) throw new Error('This account is no longer authorized by WalletConnect');
    return session;
  };
  return {
    signPayload: async (payload) => {
      const session = authorized(payload);
      const result = await client.request<{ signature: `0x${string}` }>({
        topic: session.topic,
        chainId: walletConnectChain(genesisHash),
        request: {
          method: 'polkadot_signTransaction',
          params: { address: payload.address, transactionPayload: payload },
        },
      });
      authorized(payload);
      if (!/^0x[0-9a-f]+$/i.test(result.signature)) throw new Error('WalletConnect returned an invalid signature');
      return { id: ++id, signature: result.signature };
    },
  };
}
