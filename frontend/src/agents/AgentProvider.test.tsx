import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { AgentProvider, refused, useAgent } from "./AgentProvider";
import { AgentWidget } from "../components/agent/AgentWidget";
import TaskDetail from "../pages/TaskDetail";
import { TASK_MANAGER_ADDRESS } from "../lib/constants";

const proof = vi.hoisted(() => vi.fn());
vi.mock("../contexts/Web3Context", () => {
  const taskManager = { workerBondAmount: async () => 1n, recordSubmissionProof: proof };
  return { useWeb3: () => ({ account: "worker", taskManager, networkName: "Monad Testnet" }) };
});
afterEach(() => vi.unstubAllGlobals());

let registry: NonNullable<ReturnType<typeof useAgent>>;
function Probe() {
  registry = useAgent()!;
  return null;
}

it("blocks external and privileged routes and defaults to denial without a widget", async () => {
  render(<MemoryRouter><AgentProvider><Probe /></AgentProvider></MemoryRouter>);
  for (const path of ["//example.com", "/\\example.com", "/admin", "/task/../admin", "https://example.com"]) {
    expect(await registry.invokeAction("navigate_workspace", { path })).toEqual(refused);
  }
  const handler = vi.fn();
  registry.registerAction("cancel_task", { effect: "irreversible", handler });
  expect(await registry.invokeAction("cancel_task", {})).toEqual(refused);
  expect(handler).not.toHaveBeenCalled();
});

it("projects only public metadata and requires consent before saving a submission", async () => {
  const project = {
    taskId: "p1", contractAddress: TASK_MANAGER_ADDRESS, creator: "creator", status: "ACTIVE",
    description: "Public brief", solution: "private", subtasks: [{
      subtaskId: "s1", worker: "worker", state: "CLAIMED", reward: "1", rangeLabel: "Research",
      submissionContent: "private", disputeEvidence: "private", submissions: [{ storagePath: "private" }],
    }],
  };
  const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => project });
  vi.stubGlobal("fetch", fetcher);
  render(<MemoryRouter initialEntries={["/task/p1"]}><AgentProvider>
    <Probe /><AgentWidget /><Routes><Route path="/task/:taskId" element={<TaskDetail />} /></Routes>
  </AgentProvider></MemoryRouter>);
  await screen.findByRole("button", { name: /^Research/ });
  const detail = await registry.invokeAction("get_task_detail", {});
  expect(detail).toMatchObject({ taskId: "p1", description: "Public brief" });
  expect(JSON.stringify(detail)).not.toContain("private");
  expect(fetcher).toHaveBeenLastCalledWith(expect.stringContaining("/api/tasks/p1"), { credentials: "omit", cache: "no-store" });
  const args = { subtaskId: "s1" };
  await act(async () => { await registry.invokeAction("draft_submission", { ...args, content: "local draft" }); });
  expect(screen.getByLabelText("Your deliverable")).toHaveValue("local draft");
  let pending!: Promise<unknown>;
  act(() => { pending = registry.invokeAction("submit_subtask", args); });
  expect(screen.getByRole("dialog")).toHaveTextContent("local draft");
  expect(fetcher).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(await pending).toEqual(refused);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(proof).not.toHaveBeenCalled();
  fetcher.mockResolvedValueOnce({ ok: false, json: async () => ({}) });
  act(() => { pending = registry.invokeAction("submit_subtask", args); });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Confirm action" }));
    await pending;
  });
  expect(fetcher).toHaveBeenLastCalledWith(expect.stringContaining("/api/submissions"),
    expect.objectContaining({ method: "POST", body: JSON.stringify({ subtaskId: "s1", worker: "worker", content: "local draft" }) }));
});
