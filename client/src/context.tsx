import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import type { FlashbarProps } from '@cloudscape-design/components/flashbar';
import DeleteModal, { DeleteRequest } from './components/DeleteModal';

interface Notify {
  error(e: unknown): void;
  success(message: string): void;
  /** Runs an action, flashes success or error, and returns whether it succeeded. */
  run(action: () => Promise<unknown>, successMessage: string): Promise<boolean>;
}

interface Split { header: string; content: ReactNode }

const Ctx = createContext<{
  notify: Notify;
  flashes: FlashbarProps.MessageDefinition[];
  split: Split | null;
  setSplit(s: Split | null): void;
  confirmDelete(req: DeleteRequest): Promise<boolean>;
} | null>(null);

let seq = 0;

export function AppProvider({ children }: { children: ReactNode }) {
  const [flashes, setFlashes] = useState<FlashbarProps.MessageDefinition[]>([]);
  const [split, setSplit] = useState<Split | null>(null);
  const [pending, setPending] = useState<{ req: DeleteRequest; resolve(ok: boolean): void }>();

  const notify = useMemo<Notify>(() => {
    const push = (type: FlashbarProps.Type, header: string, content?: string) => {
      const id = String(++seq);
      const dismiss = () => setFlashes((f) => f.filter((x) => x.id !== id));
      setFlashes((f) => [{ id, type, header, content, dismissible: true, onDismiss: dismiss, dismissLabel: 'Dismiss' }, ...f].slice(0, 5));
      if (type === 'success') setTimeout(dismiss, 5000);
    };
    const n: Notify = {
      error(e) {
        const err = e as { name?: string; message?: string; status?: number };
        if (err.status === 501 || /NotImplemented|NotSupported/i.test(err.name ?? '')) {
          push('warning', 'This operation is not supported by aws-emulator', err.message);
        } else {
          push('error', err.name ?? 'Error', err.message ?? String(e));
        }
      },
      success: (m) => push('success', m),
      async run(action, successMessage) {
        try {
          await action();
          n.success(successMessage);
          return true;
        } catch (e) {
          n.error(e);
          return false;
        }
      },
    };
    return n;
  }, []);

  const confirmDelete = useMemo(() => (req: DeleteRequest) => new Promise<boolean>((resolve) => setPending({ req, resolve })), []);
  const close = (ok: boolean) => { pending?.resolve(ok); setPending(undefined); };

  return (
    <Ctx.Provider value={{ notify, flashes, split, setSplit, confirmDelete }}>
      {children}
      {pending && <DeleteModal {...pending.req} onConfirm={() => close(true)} onDismiss={() => close(false)} />}
    </Ctx.Provider>
  );
}

const useApp = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('AppProvider missing');
  return ctx;
};

export const useNotify = () => useApp().notify;
export const useFlashes = () => useApp().flashes;
export const useSplitState = () => useApp().split;
/** Console-style "type confirm to delete" dialog; resolves true when confirmed. */
export const useConfirmDelete = () => useApp().confirmDelete;

/**
 * Shows content in the AppLayout split panel while the calling page is mounted.
 * `deps` must be state values: the split content is a fresh object each render, so depending on it would loop.
 */
export function useSplitPanel(split: Split | null, deps: unknown[]) {
  const { setSplit } = useApp();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setSplit(split), deps);
  useEffect(() => () => setSplit(null), [setSplit]);
}
