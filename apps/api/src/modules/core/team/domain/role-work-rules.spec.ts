import { CHAT_ACTIONS } from "@/modules/core/ai/ai.module";
import { PLAN_ACTION } from "./plan-rules";
import { PRODUCT_CONCEPT_ACTION, PRODUCT_MODEL_ACTION, PRODUCT_PREVIEW_ACTION, PRODUCT_SHOT_ACTION } from "./product-rules";
import { TALK_ACTION } from "./role-chat-rules";
import { WORK_KINDS, workKindOf } from "./role-work-rules";
import { DESIGN_ACTION, TASK_ACTION } from "./task-rules";

describe("what kind of work an AI call was", () => {
  it("names the chat, the plan and a talk; every other action of the team is a task's", () => {
    expect(WORK_KINDS).toEqual(["chat", "plan", "talk", "task", "site", "catalog"]);
    // Preparing a product for the store: the Store manager's.
    expect(workKindOf("store.product")).toBe("catalog");
    // Drafting a store's site: the Web designer's draft and the Designer's pictures for it.
    for (const action of ["site.fill", "site.pictures", "site.picture"]) expect(workKindOf(action)).toBe("site");
    for (const action of CHAT_ACTIONS) expect(workKindOf(action)).toBe("chat");
    expect(workKindOf(PLAN_ACTION)).toBe("plan");
    expect(workKindOf(TALK_ACTION)).toBe("talk");
    for (const action of [TASK_ACTION, DESIGN_ACTION, PRODUCT_SHOT_ACTION, PRODUCT_CONCEPT_ACTION, PRODUCT_PREVIEW_ACTION, PRODUCT_MODEL_ACTION]) expect(workKindOf(action)).toBe("task");
    // A step added to a task later needs nothing here.
    expect(workKindOf("team.some_new_step")).toBe("task");
  });

  it("is no kind for work that is not the team's", () => {
    expect(workKindOf("brief.draft")).toBeNull();
    expect(workKindOf("brief.read_photo")).toBeNull();
    expect(workKindOf("constructor")).toBeNull();
  });
});
