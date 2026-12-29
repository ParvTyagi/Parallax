export const providers = {
  OpenAI: "https://api.openai.com/v1",
  OpenRouter: "https://openrouter.ai/api/v1",
};
export type Config = { provider: keyof typeof providers; model: string; key: string };
export const initialConfig: Config = { provider: "OpenAI", model: "gpt-4o-mini", key: "" };

export function AgentSettings({ config, change, done }: {
  config: Config; change: (next: Config) => void; done: () => void;
}) {
  return <div className="space-y-5 p-5">
    <h3 className="font-semibold">Model settings</h3>
    <label className="block text-sm">Provider
      <select className="select mt-2 w-full" value={config.provider}
        onChange={event => change({ provider: event.target.value as Config["provider"], model: "", key: "" })}>
        {Object.keys(providers).map(name => <option key={name}>{name}</option>)}
      </select>
    </label>
    <label className="block text-sm">Model
      <input className="input mt-2 w-full" autoComplete="off" value={config.model}
        onChange={event => change({ ...config, model: event.target.value })} />
    </label>
    <label className="block text-sm">API key
      <input className="input mt-2 w-full" type="password" autoComplete="off" spellCheck={false}
        value={config.key} onChange={event => change({ ...config, key: event.target.value })} />
    </label>
    <p className="text-sm opacity-70">Your key stays in memory until cleared or reloaded. Requests go directly to {config.provider} and may incur charges. Changing settings clears the conversation.</p>
    <div className="flex gap-2">
      <button className="btn btn-primary" disabled={!config.key.trim() || !config.model.trim()} onClick={done}>Use model</button>
      <button className="btn btn-ghost" onClick={() => change(initialConfig)}>Clear settings</button>
    </div>
  </div>;
}
