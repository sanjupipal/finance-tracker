# Definition of Ready (DoR)

A backlog item is considered "Ready" when it meets all of the following criteria:

## 1. Clear Business Objective
- [ ] Business problem is clearly described
- [ ] User need is defined
- [ ] Measurable outcome is specified

## 2. Acceptance Criteria
- [ ] Acceptance criteria are testable
- [ ] Each criterion can be verified with evidence
- [ ] Success/failure conditions are clear

## 3. Identified Dependencies
- [ ] Blockers are documented
- [ ] Required approvals are identified
- [ ] Integration points are known

## 4. Technical Approach
- [ ] Initial technical approach is defined
- [ ] Architecture decisions are documented (ADR)
- [ ] File ownership is assigned

## 5. Known Risks and Approvals
- [ ] Risks are identified and documented
- [ ] Required approvals are obtained
- [ ] Scope changes are approved

## 6. Testable Completion
- [ ] Test strategy is defined
- [ ] Test coverage expectations are set
- [ ] Verification steps are documented

## Owner
**Product Owner** is responsible for ensuring DoR is met before work begins.

## Documentation Location
All DoR criteria must be documented in the backlog item in `docs/backlog/`.

## Example
```
## Backlog Item: Add SMS Import

### DoR Checklist
- [x] Clear Business Objective
- [x] Acceptance Criteria
- [x] Identified Dependencies
- [x] Technical Approach
- [x] Known Risks and Approvals
- [x] Testable Completion

### Business Objective
Users need to import SMS messages from iOS export to track transactions.

### Acceptance Criteria
1. User can select exported SMS file from device
2. Messages are parsed and stored in raw_messages table
3. Rule engine processes messages to extract transactions
4. Confirmed transactions appear in transaction list

### Technical Approach
1. Add iOS document picker plugin
2. Implement import endpoint in ApiController
3. Add ImportService for message parsing

### Known Risks
- File format variations may require parsing improvements
- iOS Safari restrictions may limit file access
```
