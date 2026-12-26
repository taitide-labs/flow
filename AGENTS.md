# Flow — Agent Collaboration Contract (AX)

This repository contains a live **Flow** visual requirements & Event Modeling canvas backed by plain files in `.flow/`.

## How External Agents Collaborate with the Human

1. **Inspect current state & open decisions**:
   ```bash
   bun run flow status
   bun run flow comments --open
   bun run flow context
   ```
2. **Edit screens with minimal tokens**:
   - Edit semantic HTML fragments directly in `.flow/screens/*.html`.
   - Do **not** include `<!DOCTYPE>`, CSS resets, or theme variables — Flow injects `.flow/tokens.json` (`--fl-*` variables and `.fl-btn`, `.fl-badge`, `.fl-card`, `.fl-input`) automatically.
   - Annotate interactive triggers with `data-flow-id="<id>" data-flow-command="<commandNodeId>"` and projected views with `data-flow-id="<id>" data-flow-view="<readModelNodeId>"`.
3. **Update Event Modeling & Ubiquitous Language**:
   - Edit `.flow/model.json` (Commands, Domain Events, Read Models, Automations, GWT acceptance specs, and DOM bindings).
   - Edit `.flow/glossary.json` to keep Ubiquitous Language consistent.
4. **Resolve human comments**:
   ```bash
   bun run flow comment resolve cmt-1 --reply "Implemented opt-in verification toggle in ApproveDiff."
   ```
   Any file saved in `.flow/` streams to the human's canvas over WebSocket in <50ms.
