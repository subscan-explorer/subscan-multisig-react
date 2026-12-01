import type { Injected, InjectedAccount } from '@polkadot/extension-inject/types';
import type SignClient from '@walletconnect/sign-client';
import type { SessionTypes } from '@walletconnect/types';
import { sessionAccounts, walletConnectChain, walletConnectSigner } from './walletConnectSession';

let clientPromise: Promise<SignClient> | undefined;

async function getClient(projectId: string) {
  if (!clientPromise) {
    clientPromise = import('@walletconnect/sign-client')
      .then(({ default: Client }) =>
        Client.init({
          projectId,
          logger: 'silent',
          metadata: {
            name: 'Subscan Multisig',
            description: 'Substrate multisignature wallet',
            url: window.location.origin,
            icons: [`${window.location.origin}/logo192.png`],
          },
        })
      )
      .catch((error) => {
        clientPromise = undefined;
        throw error;
      });
  }
  return clientPromise;
}

function checkAborted(signal: AbortSignal) {
  if (signal.aborted) throw new Error('WalletConnect connection cancelled');
}

const disconnected = { code: 6000, message: 'User disconnected' };

// eslint-disable-next-line complexity
export async function enableWalletConnect(
  projectId: string,
  genesisHash: string,
  signal: AbortSignal,
  onDisconnect: () => void
): Promise<Injected> {
  if (!projectId) throw new Error('WalletConnect is not configured');
  const client = await getClient(projectId);
  checkAborted(signal);
  let session = client.session.getAll().find((item) => sessionAccounts(item, genesisHash).length > 0);
  let active = true;
  const subscribers = new Set<(accounts: InjectedAccount[]) => void>();
  const closeSession = (item: SessionTypes.Struct) => {
    void client.disconnect({ topic: item.topic, reason: disconnected }).catch(() => undefined);
  };
  const onUpdate = ({ topic, params }: { topic: string; params: { namespaces: SessionTypes.Namespaces } }) => {
    if (topic !== session?.topic) return;
    session = { ...session, namespaces: params.namespaces };
    const accounts = sessionAccounts(session, genesisHash);
    if (!accounts.length) onDisconnect();
    else subscribers.forEach((subscriber) => subscriber(accounts));
  };
  const onDelete = ({ topic }: { topic: string }) => {
    if (topic === session?.topic) onDisconnect();
  };
  const cleanup = () => {
    active = false;
    client.off('session_update', onUpdate);
    client.off('session_delete', onDelete);
    client.off('session_expire', onDelete);
    subscribers.clear();
    if (session) closeSession(session);
    signal.removeEventListener('abort', cleanup);
  };
  signal.addEventListener('abort', cleanup, { once: true });
  client.on('session_update', onUpdate);
  client.on('session_delete', onDelete);
  client.on('session_expire', onDelete);
  try {
    if (!session) {
      session = await pair(client, projectId, genesisHash, signal);
    }
    checkAborted(signal);
    if (!sessionAccounts(session, genesisHash).length) throw new Error('Wallet did not authorize this network');
    return {
      accounts: {
        get: async () => (active && session ? sessionAccounts(session, genesisHash) : []),
        subscribe: (subscriber) => {
          subscribers.add(subscriber);
          return () => {
            subscribers.delete(subscriber);
          };
        },
      },
      signer: walletConnectSigner(client, () => (active ? session : undefined), genesisHash),
    };
  } catch (error) {
    cleanup();
    throw error;
  }
}

async function pair(client: SignClient, projectId: string, genesisHash: string, signal: AbortSignal) {
  const { WalletConnectModal } = await import('@walletconnect/modal');
  checkAborted(signal);
  const { uri, approval } = await client.connect({
    requiredNamespaces: {
      polkadot: {
        chains: [walletConnectChain(genesisHash)],
        methods: ['polkadot_signTransaction'],
        events: ['accountsChanged', 'chainChanged'],
      },
    },
  });
  let cancelled = signal.aborted;
  let stopWatching: (() => void) | undefined;
  let abort: () => void = () => undefined;
  const approved = approval().then((session) => {
    if (cancelled) {
      void client.disconnect({ topic: session.topic, reason: disconnected }).catch(() => undefined);
      throw new Error('WalletConnect connection cancelled');
    }
    return session;
  });
  if (cancelled) {
    void approved.catch(() => undefined);
    checkAborted(signal);
  }
  const modal = new WalletConnectModal({
    projectId,
    enableExplorer: false,
    themeMode: 'light',
    themeVariables: { '--wcm-z-index': '2000' },
  });
  const cancellation = new Promise<never>((_, reject) => {
    abort = () => {
      cancelled = true;
      reject(new Error('WalletConnect connection cancelled'));
    };
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
  const result = Promise.race([approved, cancellation]);
  void result.catch(() => undefined);
  try {
    if (uri && !cancelled) {
      await modal.openModal({ uri });
      stopWatching = modal.subscribeModal(({ open }) => {
        if (!open) abort();
      });
    }
    return await result;
  } finally {
    stopWatching?.();
    signal.removeEventListener('abort', abort);
    modal.closeModal();
  }
}
