import * as Dialog from "@radix-ui/react-dialog";
import { useLayoutEffect, useState } from "react";
import { deny, useAgent, type Args } from "../../agents/AgentProvider";
import { AgentDrawer } from "./AgentDrawer";

type Request = { name: string; args: Args; review?: Args; finish: (accepted: boolean) => void };

export function AgentWidget() {
  const registry = useAgent();
  const [request, setRequest] = useState<Request | null>(null);
  useLayoutEffect(() => {
    if (!registry) return;
    let cancel: (() => void) | undefined;
    registry.confirmHandlerRef.current = (name, args, review) => new Promise(resolve => {
      const finish = (accepted: boolean) => {
        clearTimeout(timeout);
        cancel = undefined;
        setRequest(null);
        resolve(accepted);
      };
      cancel = () => finish(false);
      const timeout = setTimeout(cancel, 60000);
      setRequest({ name, args, review, finish });
    });
    return () => {
      registry.confirmHandlerRef.current = deny;
      cancel?.();
    };
  }, [registry]);

  return <>
    <AgentDrawer />
    {request && <Dialog.Root open onOpenChange={open => { if (!open) request.finish(false); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/50" />
        <Dialog.Content data-theme="parallax" className="fixed left-1/2 top-1/2 z-[71] max-h-[90dvh] w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-auto rounded-xl bg-base-100 p-6 text-base-content">
          <Dialog.Title className="font-semibold">Review {request.name}</Dialog.Title>
          <Dialog.Description className="text-sm">
            {request.name === "submit_subtask" ? "Confirming saves this submission before the wallet prompt. Rejecting the transaction cannot undo that save." : "This action may move funds or change your task permanently."}
          </Dialog.Description>
          <pre className="whitespace-pre-wrap break-all rounded-lg bg-base-200 p-3 text-xs">{JSON.stringify({ action: request.name, parameters: request.args, context: request.review }, null, 2)}</pre>
          <div className="flex justify-end gap-2">
            <button className="btn btn-ghost" onClick={() => request.finish(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={() => request.finish(true)}>Confirm action</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>}
  </>;
}
