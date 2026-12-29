// Local-only definitions. The React host supplies the per-engine dispatcher.
import { Engine } from "./runtime/engine.js";
import { ActionRegistry } from "./runtime/actions.js";

const string = { type: "string" };
const id = { subtaskId: { ...string, minLength: 1 } };
const choice = (...values) => ({ ...string, enum: values });

export function registerActions(actions) {
  function add(name, effect, description, properties = {}, required = Object.keys(properties)) {
    actions.register({
      name, effect, description,
      inputSchema: { type: "object", properties, required, additionalProperties: false },
      execute: () => ({ ok: false, reason: "Open the Parallax workspace." }),
    });
  }
  add("get_marketplace_state", "read", "Read up to 20 public open tasks and current filters on /worker.");
  add("get_task_detail", "read", "Read public metadata on the current task page.");
  add("update_worker_filters", "write", "Change marketplace filters.", {
    searchQuery: string, sortBy: choice("newest", "reward"), activeTab: choice("available", "active", "completed")
  }, []);
  add("update_profile_filter", "write", "Filter the current worker profile.", {
    filterState: choice("ALL", "VERIFIED", "VERIFICATION_FAILED", "IN_DISPUTE", "SUBMITTED", "CLAIMED")
  });
  add("draft_new_project", "write", "Fill the creation form. Budget is a decimal MON string.", { description: string, budget: string });
  add("draft_submission", "write", "Fill a claimed subtask draft without submitting.", { ...id, content: string });
  add("navigate_workspace", "write", "Open a local non-admin workspace route.", { path: string });
  add("claim_subtask", "irreversible", "Request a bonded claim.", id);
  add("submit_subtask", "irreversible", "Save the current draft and record proof on chain.", id);
  add("forfeit_claim", "irreversible", "Forfeit a claim and its bond.", id);
  add("dispute_subtask", "irreversible", "Dispute failed verification.", id);
  add("cancel_task", "irreversible", "Cancel the current project.");
}

export async function createAssistant(config, invoke) {
  const engine = new Engine(config);
  engine.actions = new class extends ActionRegistry {
    async execute(plan, confirm, invocationId) {
      const receipts = await super.execute(plan, confirm, invocationId);
      // The engine uses null for cancellation. A nested refusal inside a
      // "succeeded" receipt would misreport a declined or unavailable action.
      if (plan.length === 1 && plan[0].entry.effect === "irreversible" &&
          receipts?.[0]?.result?.ok === false) return null;
      return receipts;
    }

    register(scope, definition) {
      if (scope.network !== "parallax" || new URL(scope.base).origin !== location.origin)
        throw new Error("Only local Parallax actions are supported");
      return super.register(scope, definition, args => invoke(definition.name, args));
    }
  }();
  // Delegate the actual decision to invokeAction, including its live page checks.
  engine.onActionConfirm = async items => items.length === 1 &&
    items[0].origin === location.origin && items[0].effect === "irreversible";
  await engine.loadTop();
  return engine;
}
