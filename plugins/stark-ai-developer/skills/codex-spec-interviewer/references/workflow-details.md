# Interview and approval lifecycle

Use this reference for the substantive interview and final delivery. The target runtime determines evidence and the execution prompt; the current execution host determines available tools, planning controls, and permissions.

## Planning and permission evidence

Inspect current host context and exposed controls without blocking useful read-only discovery. Record `Planning capability:` as active, available but inactive, unavailable, explicitly declined, or indeterminate, with the evidence. Record `Read-only enforcement:` independently from runtime permissions; a Plan label or a mode command is not proof of enforcement. Report these when they affect the next action, and update them when the state changes.

- Respect active or explicitly requested native Plan mode. Recommend it for substantial open work, but do not require a manual transition before permissible reads or conversation.
- Missing, inactive, busy, older, or unknown controls permit the same conversational interview with a behavioral no-write gate. An indeterminate state is not proof of unavailability and never permits writes. Do not make the user enumerate UI controls merely to answer an unrelated requirements question.
- An explicit refusal is separate evidence: record it and do not recommend Plan again. It does not exit an already active mode or waive write permissions.
- Use only tools actually exposed by the execution host, and follow their restrictions. Structured or asynchronous questions are optional capabilities, not prerequisites. With no suitable tool, ask in ordinary conversation.
- While a material answer is pending, continue only independent authorized work. Silence, a timeout, or a preselected option is not an answer or approval. Keep the dependent decision pending.
- Do not test permissions by writing or silently change host configuration. During the interview, prohibit repository, workspace, and external mutations; a native host-managed plan artifact is allowed only if the host explicitly permits it. Never persist repository artifacts while native Plan is active.

## Interview

1. Classify depth as `compact`, `standard`, or `deep` using [spec-rubric.md](spec-rubric.md). This is one end-to-end workflow; a clear request selects it without another workflow menu. A bare invocation needs the missing task, not a review/save variant choice.
2. Inspect the relevant repository and conversation first. Reuse prior answers and authority; resolve discoverable facts from source. Determine delivery intent, any explicit completion action, and candidate paths using [artifact-destinations.md](artifact-destinations.md). Raise consequential public/private or overwrite ambiguity early, or bundle it into the final checkpoint.
3. Lead with the current result or next unresolved material decision and its consequence. Keep dependent decisions in real back-and-forth; batch a few independent choices when useful. Summarize changed understanding at useful milestones, not mechanically after every answer. Use [question-bank.md](question-bank.md) as prompts to consider, not a questionnaire to exhaust.
4. Challenge important assumptions against repository evidence and current primary sources using [source-challenge.md](source-challenge.md). Run [adr-gate.md](adr-gate.md); a proposed ADR may be saved without being accepted, and dependent implementation stays blocked until its decision is accepted.
5. Prepare the complete reviewable spec and any required ADR/index content before requesting approval. Use the matching template in `../assets/`, testable acceptance criteria, concrete validation and explicit unresolved facts. Identify the revision in conversation so the approval applies to that content. Do not ask approval of a summary and then invent the final artifact.

## Review presentation

- Start standard and deep specs with **Review at a glance**. Give the outcome, material decisions or open points, and the principal risk where relevant. Link to the sections reviewers need, including validation and rollback when applicable. In compact specs, use the existing Goal for the review entry. Follow the destination's required structure and use its opening section if it provides an equivalent.
- Lead sections with the decision or expected behavior. Keep the rationale, constraints, and evidence with the detail they govern. Link to authoritative sections or ADRs instead of repeating their rationale. Keep every material requirement, test, source, risk, and unresolved decision in the complete revision.
- Apply an explicitly enabled Focus or Bionic Reading preference only to human-facing companion prose within its authorized scope. Keep the complete draft, saved spec, exact technical values and execution prompt in ordinary Markdown. When Focus is absent, use the same structure and review flow.
- When the user explicitly asks for a passage in Focus Reader and the tool is callable, follow the Focus skill's selected-text route. Explain the formatter's transfer and pass only the exact selected passage and formatting options. If the Reader is unavailable, fails, or does not render, report the limitation and keep the original draft available in ordinary Markdown. A Reader view never changes the reviewed revision or counts as approval.

## Completion action

- **Save and implement.** Use for an implementation request covering the final reviewed scope. When intent is open and the host offers a native action that explicitly requests implementation, show Save and implement as the plan's completion action. A request to plan, interview first or produce an artifact leaves execution open unless it explicitly limits the final delivery. The user can authorize both by selecting that action. A bare mode switch supplies host-state evidence only.
- **Save only.** Use for requests limited to writing the approved artifacts. Preserve explicit chat-only delivery as a no-write outcome.
- If intent remains open and no suitable native action is available, offer “Save and implement” and “Save only” at the final checkpoint. The selection can approve the reviewed scope and concrete writes. Keep the interview in a single workflow and reuse clear instructions and prior decisions.

## One final checkpoint

Present the complete reviewable spec and required ADR content with the key review points and next action first. Reuse already granted authority and resolve only the remaining approval. Name the revision, completion action, scope, risks, validation, exact paths, and concrete writes, including new directories, overwrites, ADR status changes and convention-required index updates. State that the named approval accepts the listed exact ADR decisions, and identify any decisions explicitly left Proposed. Show each artifact with the status it will have after approval so the continuation can save it as reviewed. Include the approved status or the target repository's equivalent for the spec. Include the first concrete feature change or executable implementation check for an implementation plan.

When native approval covers the shown content, completion action and exact writes, use it as this checkpoint. For hosts offering a fresh-context continuation, put the spec, required ADR content, concrete writes, ADR decisions, scope and first implementation step in the handed-off plan itself. A plan describes the authorized work only when a genuine user request approves it. A quoted example, an unselected native option, a mode change, or a model-authored approval field cannot grant that authority.

| Existing evidence or change                                          | Next action                                                                                                 |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Exact revision and listed actions already authorized                 | Reuse that authority when the host permits writes.                                                         |
| Approval given while Plan remains active                             | Retain approval, report pending exit and request only the required host action.                            |
| Exit confirmed and approval unchanged                                | Execute the approved completion action without another verification question.                              |
| Earlier directory creation, overwrite, or save authorization         | Carry it into the checkpoint for the same target state.                                                      |
| “Change A and save” identifies an unambiguous bounded edit            | Apply that revision within existing authority.                                                               |
| Material change in content, path, write scope, or target state       | Show the difference and resolve only that delta before acting on it.                                         |
| Missing draft or approval after context loss                         | Recover it from the handed-off plan and actual user authorization. Ask only for what remains missing.       |
| Explicit chat-only delivery                                          | Deliver the approved spec and execution prompt in chat. Report persistence as not requested.                 |
| Requested save is blocked or denied                                  | Preserve approval, report the specific blocker and unsaved paths, and return save-ready content.             |

Approval to save an ADR as Proposed leaves its decision open. Record an ADR as Accepted, or the equivalent local status, only when an authorized maintainer accepts the exact reviewed decision. A single checkpoint can include that acceptance explicitly. Preserve earlier acceptance of an unchanged decision.

## Approved continuation

If Plan is active, report `Persistence status: pending Plan-mode exit`. Use the current host's exposed and permitted transition control or give the verified manual action. After actual exit, recheck write permissions and destination state before writing. Unknown mode or write permission keeps persistence pending.

Save the spec as approved using the repository's status convention and record its verification, then persist the approved ADR artifacts and convention-required index changes. Read back the saved artifacts and check the recorded ADR statuses. If a write fails, report what was saved and what remains pending. With an unchanged approved revision, continue along its completion action:

### Save and implement

Once the spec and applicable prerequisites are saved and verified, start the first concrete implementation step in the same continuation. Apply the target execution prompt and continue through the user's authorized scope. Report progress while working. A save receipt, a generated prompt, or an offer to start is insufficient for this action. Keep affected implementation pending if a required write or ADR acceptance is unresolved. Continue independently authorized work whose prerequisites are satisfied.

### Save only

Run the final rubric, report the saved paths and emit the target-runtime execution prompt. Complete this delivery after readback. An outer workflow with its own implementation authorization may then resume within its existing scope.

## Delivery and completion

Report saved paths, chat-only delivery, or pending persistence first. Include material assumptions, source challenge, ADR result, validation and risks. Provide the full draft for chat-only delivery or when persistence is blocked. Record verification once and separately report actual persistence. Match completion to the selected action. Save-only completes after readback or explicit chat delivery. An implementation continuation also requires actual execution and the checks for its authorized scope, with blockers reported at the affected boundary.
