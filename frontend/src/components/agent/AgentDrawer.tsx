import * as Dialog from "@radix-ui/react-dialog";
import { MessageCircle, Send, Settings2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { refused, useAgent } from "../../agents/AgentProvider";
import { AgentSettings, initialConfig, providers, type Config } from "./AgentSettings";

type Assistant = { run(message: string): Promise<string> };
type Message = { from: "You" | "Parallax"; text: string };

export function AgentDrawer() {
  const registry = useAgent();
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [config, setConfig] = useState(initialConfig);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const engine = useRef<Assistant | null>(null);
  const active = useRef(false);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => () => { active.current = false; }, []);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, busy, settings, open]);

  function change(next: Config) {
    engine.current = null;
    setConfig(next);
    setMessages([]);
  }

  async function send() {
    const message = input.trim();
    if (!registry || !message || busy) return;
    if (!config.key.trim() || !config.model.trim()) return setSettings(true);
    setBusy(true);
    active.current = true;
    setInput("");
    setMessages(prev => [...prev, { from: "You", text: message }]);
    try {
      if (!engine.current) {
        const url = "/site-actions.js";
        const { createAssistant } = await import(/* @vite-ignore */ url);
        engine.current = await createAssistant({
          originUrl: location.origin, routerOverride: providers[config.provider],
          modelOverride: config.model.trim(), byokKey: config.key.trim(),
        }, (name: string, args: Record<string, string>) =>
          active.current ? registry.invokeAction(name, args) : refused);
      }
      const text = await engine.current!.run(message);
      setMessages(prev => [...prev, { from: "Parallax", text }]);
    } catch {
      engine.current = null;
      setMessages(prev => [...prev, { from: "Parallax", text: "Connection interrupted. Check your settings and the workspace before retrying any action." }]);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <Dialog.Trigger aria-label="Open Parallax assistant" className="btn btn-neutral btn-circle fixed bottom-5 right-5 z-40 size-12 shadow-lg">
      <MessageCircle size={21} />
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/20" />
      <Dialog.Content data-theme="parallax" className="fixed bottom-0 right-0 z-50 flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-base-100 text-base-content shadow-xl sm:h-dvh sm:w-[400px] sm:rounded-none">
        <header className="flex items-center gap-1 border-b border-base-300 p-4">
          <Dialog.Title className="mr-auto font-semibold">Parallax assistant</Dialog.Title>
          <button className="btn btn-ghost btn-sm" disabled={busy} aria-label="Model settings" aria-pressed={settings} onClick={() => setSettings(!settings)}><Settings2 size={18} /></button>
          <Dialog.Close className="btn btn-ghost btn-sm" aria-label="Close assistant"><X size={18} /></Dialog.Close>
        </header>
        <Dialog.Description className="px-5 pt-4 text-xs opacity-70">Chat and public task data go to your provider. Keep private work and secrets out of chat.</Dialog.Description>
        {settings ? <div className="overflow-y-auto"><AgentSettings config={config} change={change} done={() => setSettings(false)} /></div> : <>
          <div role="log" ref={log} className="flex-1 space-y-5 overflow-y-auto p-5 text-sm">
            {!messages.length && <div className="space-y-3">
              <p>Explore open tasks or draft a project. You review each transaction before it starts.</p>
              {!config.key && <button className="btn btn-outline btn-sm" onClick={() => setSettings(true)}>Connect a model</button>}
            </div>}
            {messages.map((m, i) => <div key={i} className="whitespace-pre-wrap break-words">
              <p className="mb-1 text-xs font-semibold opacity-60">{m.from}</p>{m.text}
            </div>)}
            {busy && <p role="status">Working...</p>}
          </div>
          <form className="flex gap-2 border-t border-base-300 p-4" onSubmit={e => { e.preventDefault(); void send(); }}>
            <input aria-label="Message" className="input min-w-0 flex-1" placeholder="Ask about the workspace" value={input} onChange={e => setInput(e.target.value)} />
            <button className="btn btn-neutral" aria-label="Send" disabled={busy || !input.trim()}><Send size={17} /></button>
          </form>
        </>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
