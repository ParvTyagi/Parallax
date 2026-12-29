import { createContext, useContext, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { useNavigate } from "react-router-dom";

export type Args = Record<string, string>;
type Action = {
  effect: "read" | "write" | "irreversible";
  handler: (args: Args) => unknown;
  // Shown locally only, never in a tool receipt.
  review?: Args;
};
type Confirm = (name: string, args: Args, review?: Args) => Promise<boolean>;
interface Registry {
  registerAction(name: string, action: Action): () => void;
  invokeAction(name: string, args: Args): Promise<unknown>;
  confirmHandlerRef: RefObject<Confirm>;
}
export const deny = async () => false;
export const refused = { ok: false, reason: "Action unavailable or declined. Check the current page." };
const Context = createContext<Registry | null>(null);
export const useAgent = () => useContext(Context);

export function usePageActions(actions: Record<string, Action>) {
  const registry = useAgent();
  useLayoutEffect(() => {
    if (!registry) return;
    const cleanups = Object.entries(actions).map(([name, action]) => registry.registerAction(name, action));
    return () => cleanups.forEach(remove => remove());
  }, [registry, actions]);
}

const workspace = /^\/(?:app|creator\/(?:dashboard|new)|worker(?:\/(?:explore|0x[\da-fA-F]{40}))?|(?:task|workspace)\/[\w-]+)$/;

export function AgentProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const confirmHandlerRef = useRef<Confirm>(deny);
  const registry = useMemo<Registry>(() => {
    const actions = new Map<string, Action>();
    let pending = false;
    return {
      confirmHandlerRef,
      registerAction(name, action) {
        actions.set(name, action);
        return () => { if (actions.get(name) === action) actions.delete(name); };
      },
      async invokeAction(name, input) {
        const action = actions.get(name);
        if (!action || pending) return refused;
        const args = Object.freeze({ ...input });
        if (action.effect !== "irreversible") return (await action.handler(args)) ?? { ok: true };
        pending = true;
        try {
          const accepted = await confirmHandlerRef.current(name, args, action.review);
          // Reject stale closures after navigation, account changes or draft edits.
          if (!accepted || actions.get(name) !== action) return refused;
          return await action.handler(args);
        } finally {
          pending = false;
        }
      },
    };
  }, []);
  useLayoutEffect(() => registry.registerAction("navigate_workspace", {
    effect: "write",
    handler: ({ path }) => {
      if (typeof path !== "string" || !workspace.test(path)) return refused;
      navigate(path);
    },
  }), [registry, navigate]);
  return <Context.Provider value={registry}>{children}</Context.Provider>;
}
