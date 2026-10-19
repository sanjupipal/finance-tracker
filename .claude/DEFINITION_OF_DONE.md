# Definition of Done (DoD)

A backlog item is considered "Done" when it meets ALL of the following criteria:

## 1. Acceptance Criteria Satisfied
- [ ] All acceptance criteria are verified
- [ ] Evidence of acceptance is documented
- [ ] Product Owner approval obtained

## 2. Code Quality & Architecture
- [ ] Code follows established architecture
- [ ] Coding standards are met (Checkstyle, ESLint)
- [ ] No technical debt introduced (or documented)

## 3. Automated Tests Pass
- [ ] Relevant automated tests pass
- [ ] Test coverage meets expectations
- [ ] No regressions introduced

## 4. Review Compliance
- [ ] API changes are reviewed
- [ ] Database changes are reviewed
- [ ] Security review is complete
- [ ] Architecture review is complete (if applicable)

## 5. Documentation
- [ ] Documentation is updated
- [ ] API contracts are documented
- [ ] Migration scripts are created (if needed)

## 6. Build & Regression
- [ ] Build succeeds: `./gradlew clean build`
- [ ] Frontend build succeeds: `cd frontend && npm run build`
- [ ] Regression tests pass
- [ ] Integration tests pass

## 7. Release Status
- [ ] Release status is accurately reported
- [ ] Deployment documentation is prepared
- [ ] Rollback plan is documented (if needed)

## Owner
**Release Manager** is responsible for ensuring DoD is met before release approval.

## Verification Process

```bash
# Backend verification
./gradlew clean build
./gradlew test

# Frontend verification
cd frontend && npm run build
cd frontend && npm test

# Security verification
[Security Reviewer signs off]

# Architecture verification
[Solution Architect signs off (if applicable)]
```

## Documentation Location
All DoD criteria must be documented in the release report in `docs/releases/`.

## Example
```
## Release: v1.2.0 - SMS Import Feature

### DoD Verification

#### 1. Acceptance Criteria
- [x] User can select exported SMS file from device
- [x] Messages are parsed and stored in raw_messages table
- [x] Rule engine processes messages to extract transactions
- [x] Confirmed transactions appear in transaction list

#### 2. Code Quality
- [x] Checkstyle: PASS
- [x] ESLint: PASS
- [x] Test Coverage: 85%

#### 3. Tests Pass
- [x] `./gradlew test` - 15/15 PASS
- [x] `npm test` - 9/9 PASS

#### 4. Reviews
- [x] API Review: Approved by Backend Technical Lead
- [x] Security Review: Approved by Security Reviewer

#### 5. Documentation
- [x] API contracts documented
- [x] Migration scripts created

#### 6. Build & Regression
- [x] Backend build: SUCCESS
- [x] Frontend build: SUCCESS

#### 7. Release Status
- [x] Ready for deployment

### Conclusion
All DoD criteria are met. Ready for release approval.
```
