# OptiBiz AI — Security Architecture & Secure Development Standard

**Document:** `security.md`  
**Product:** OptiBiz AI  
**Target release:** v1.0.0  
**Companion documents:** `PRD.md`, `design.md`  
**Status:** Security baseline before Week 2 implementation  
**Primary standards:** OWASP Top 10:2025, OWASP API Security Top 10:2023, OWASP ASVS 5.0.0 (target: Level 2 controls where applicable)

---

## 1. Purpose

This document defines the mandatory security architecture, coding rules, infrastructure controls, verification requirements, and release gates for OptiBiz AI v1.0.0.

The main security objectives are:

1. prevent unauthorized access to tenant/business data;
2. prevent cross-tenant data leakage;
3. prevent API leakage and unauthorized API use;
4. prevent secrets, credentials, backend source code, private source maps, model artifacts, and internal infrastructure details from becoming publicly accessible;
5. prevent clickjacking/UI-redress attacks in which OptiBiz is embedded or visually overlaid by another website;
6. prevent malicious or unvalidated redirection to external websites;
7. prevent injection, XSS, CSRF, SSRF, file-upload abuse, privilege escalation, and common API authorization flaws;
8. protect software/model/data integrity and the CI/CD supply chain;
9. fail closed and avoid exposing sensitive diagnostic information when exceptional conditions occur;
10. make security failures observable, auditable, testable, and release-blocking.

### Security assurance statement

No web application can honestly guarantee that a breach or data leak is impossible. For OptiBiz, the release objective is therefore:

> **No known Critical/High exploitable security vulnerability, no known tenant-isolation failure, no known public exposure of secrets/internal services/source maps, and all mandatory security acceptance tests passing before v1.0.0 is released.**

Any failure of a mandatory control in this document blocks production release until resolved or formally re-scoped before the release freeze.

---

## 2. Security Principles

OptiBiz MUST follow these principles across frontend, API, intelligence service, database, infrastructure, and CI/CD.

### SEC-P01 — Deny by default

Access is denied unless authentication, authorization, tenant ownership, and resource policy explicitly allow it.

### SEC-P02 — Server-side authority

The frontend is never trusted for authorization, tenant selection, role assignment, price/stock integrity, TOPSIS configuration authorization, or ownership checks.

### SEC-P03 — Least privilege

Users, containers, database accounts, CI jobs, service credentials, and runtime processes receive only the permissions required for their task.

### SEC-P04 — Defense in depth

Critical assets are protected by multiple independent controls. Example: tenant isolation is enforced through authentication context, authorization policy, query scoping, database constraints where practical, and automated cross-tenant tests.

### SEC-P05 — Minimize attack surface

Only the public web entry point and public NestJS API routes are reachable from the internet. PostgreSQL, FastAPI, metrics, internal documentation, and administrative service ports are not publicly reachable.

### SEC-P06 — Secure by default configuration

Development conveniences such as debug mode, public Swagger, stack traces, permissive CORS, development source maps, default passwords, and open database ports MUST NOT survive into production.

### SEC-P07 — Never trust input

Browser input, imported files, route parameters, query strings, headers, third-party responses, database data imported from users, and internal service responses are treated as untrusted until validated.

### SEC-P08 — No security through obscurity

Frontend JavaScript delivered to a browser can always be inspected or reverse engineered. Therefore no secret, authorization decision, signing key, database credential, privileged algorithm key, or sensitive trust decision may depend on frontend code being hidden.

### SEC-P09 — Human-in-the-loop remains authoritative

ML, expert-system, and TOPSIS outputs are advisory. They cannot directly create purchase orders, modify inventory, change permissions, or execute privileged operations.

### SEC-P10 — Security is a release criterion

Security controls are verified through automated tests, static analysis, dependency checks, configuration checks, and staging validation rather than assumed from implementation intent.

---

## 3. Threat Model Summary

### 3.1 Assets to protect

| Asset | Classification | Protection requirement |
|---|---|---|
| User password | Secret | Never plaintext; strong password hashing |
| Session/auth token | Secret | HttpOnly/secure handling; never logs/URLs |
| Database credential | Secret | Runtime secret only; never source/repository |
| Service-to-service credential | Secret | Internal use only; rotated/revocable |
| Signing/encryption keys | Secret | Secret manager/runtime injection only |
| Business sales/inventory data | Confidential | Tenant isolated; encrypted in transit; protected at rest |
| Uploaded CSV/XLSX | Confidential | Private storage, validated, access-controlled |
| Reports/exports | Confidential | Authorized download only; audited |
| ML training data | Confidential | Tenant-aware and access-controlled |
| Forecasts/diagnoses/decisions | Confidential | Tenant isolated |
| ML model artifacts | Internal/Confidential | Not user-uploadable; integrity verified |
| Backend source code | Internal | Private repository and private deployment artifact |
| Production source maps | Internal | Not publicly served |
| Audit/security logs | Confidential | Access-controlled and tamper-resistant |
| Backup data | Confidential | Encrypted and access-controlled |

### 3.2 Main threat actors

- unauthenticated internet attacker;
- authenticated malicious tenant user;
- compromised low-privilege tenant account;
- malicious user attempting cross-tenant ID manipulation;
- attacker exploiting dependency/supply-chain compromise;
- attacker abusing file imports;
- attacker abusing redirects, iframe embedding, or browser-side attacks;
- compromised internal service/container;
- accidental developer/CI misconfiguration;
- leaked repository or leaked secret.

### 3.3 Primary trust boundaries

```text
Internet / Browser
      |
      | HTTPS only
      v
Reverse Proxy / Web Entry Point
      |
      v
NestJS Public API  <----> PostgreSQL (private network)
      |
      | authenticated internal call
      v
FastAPI Intelligence Service (private network)
      |
      v
Trusted Model Artifacts
```

**Boundary rule:** the browser MUST NOT call FastAPI, PostgreSQL, storage internals, or observability services directly.

---

## 4. Security Standards Baseline

### 4.1 OWASP Top 10:2025

OptiBiz security controls MUST address:

1. A01:2025 — Broken Access Control
2. A02:2025 — Security Misconfiguration
3. A03:2025 — Software Supply Chain Failures
4. A04:2025 — Cryptographic Failures
5. A05:2025 — Injection
6. A06:2025 — Insecure Design
7. A07:2025 — Authentication Failures
8. A08:2025 — Software or Data Integrity Failures
9. A09:2025 — Security Logging and Alerting Failures
10. A10:2025 — Mishandling of Exceptional Conditions

### 4.2 OWASP API Security Top 10:2023

Because OptiBiz is API-driven, the following are mandatory design concerns:

- API1 — Broken Object Level Authorization (BOLA);
- API2 — Broken Authentication;
- API3 — Broken Object Property Level Authorization;
- API4 — Unrestricted Resource Consumption;
- API5 — Broken Function Level Authorization;
- API6 — Unrestricted Access to Sensitive Business Flows;
- API7 — Server Side Request Forgery (SSRF);
- API8 — Security Misconfiguration;
- API9 — Improper Inventory Management;
- API10 — Unsafe Consumption of APIs.

### 4.3 OWASP ASVS

OWASP Top 10 is used as the risk baseline. For concrete verification, OptiBiz targets **OWASP ASVS 5.0.0 Level 2 controls where applicable to the product**.

A later `security-checklist.md` may map individual implementation tests to exact ASVS requirement IDs after Week 2 dependencies and authentication mechanism are frozen.

---

# 5. OWASP Top 10:2025 Control Matrix

## A01:2025 — Broken Access Control

### Mandatory controls

- All authorization occurs server-side in NestJS.
- All tenant-owned resources are scoped to the authenticated organization.
- A client-supplied `organization_id` MUST NOT be trusted as authorization proof.
- The effective organization comes from authenticated membership/context.
- Every object lookup checks both object identifier and tenant ownership.
- All privileged functions require explicit permission checks.
- Default policy is deny.
- URL guessing or changing UUIDs must not expose another tenant's object.
- Bulk endpoints must authorize every affected object or operate entirely within authenticated tenant scope.
- Export/report endpoints use the same authorization rules as normal reads.
- Platform Admin functions are separated from tenant roles.
- Role changes, invitations, exports, destructive operations, and security configuration changes are audit logged.

### Tenant query invariant

For every tenant-owned record:

```text
resource.organization_id == authenticated_context.organization_id
```

must be true before read, update, delete, export, forecast, diagnosis, or decision processing.

### Required tests

- Tenant A cannot GET Tenant B object by ID.
- Tenant A cannot PATCH/DELETE Tenant B object.
- Tenant A cannot infer Tenant B data through filters, counts, exports, analytics, forecasts, search, errors, or pagination metadata.
- Staff cannot execute Owner-only or Platform Admin actions.
- Role/permission fields cannot be mass-assigned through JSON payloads.

---

## A02:2025 — Security Misconfiguration

### Mandatory controls

- Production uses `NODE_ENV=production` and equivalent Python production configuration.
- Debug mode and verbose stack traces are disabled.
- No default credentials exist.
- CORS uses explicit trusted origin(s); never wildcard with credentials.
- Swagger/OpenAPI UI is disabled publicly in production or protected behind explicit administrative/internal access.
- FastAPI `/docs`, `/redoc`, and `/openapi.json` are disabled in production unless available only on the internal network with authentication.
- Directory listing is disabled.
- `.env`, `.git`, repository files, test fixtures, migration dumps, logs, and backup files are not part of the public web root.
- Database and FastAPI ports are not published to the public network in production.
- Production error responses use generic messages and a correlation/request ID, not stack traces or filesystem paths.
- Security headers in Section 13 are mandatory.
- HTTP is redirected to HTTPS and application traffic is HTTPS-only.
- Unused routes, modules, example endpoints, default pages, and test endpoints are removed or disabled.

---

## A03:2025 — Software Supply Chain Failures

### Mandatory controls

- Commit dependency lockfiles.
- CI uses reproducible/frozen dependency installation (`npm ci` or equivalent; Python locked dependencies).
- Dependency versions are reviewed and updated deliberately.
- Automated dependency vulnerability scanning runs in CI.
- SAST/code scanning runs in CI.
- Secret scanning runs before merge/release.
- Container image scanning runs before deployment.
- Build an SBOM for production releases where practical.
- Base container images use explicit version tags and, for production, SHOULD be pinned by digest.
- Third-party GitHub Actions SHOULD be pinned to immutable commit SHAs for release workflows.
- CI/CD permissions follow least privilege.
- Production deployment consumes the exact artifact/image generated by the trusted pipeline; no manual file copying into the production code directory.
- New dependencies require justification and maintenance/security review.

### Release policy

A Critical dependency vulnerability with a reachable exploit path is release-blocking. High findings are release-blocking unless proven non-applicable and recorded with evidence.

---

## A04:2025 — Cryptographic Failures

### Mandatory controls

- TLS 1.2+ only; TLS 1.3 preferred.
- Plain HTTP redirects to HTTPS and never handles authenticated sessions.
- Passwords are never encrypted or stored plaintext; they are password-hashed.
- Preferred password hashing: **Argon2id** using parameters meeting or exceeding current OWASP guidance; initial baseline `m >= 19 MiB`, `t >= 2`, `p >= 1`, tuned against deployment performance before production.
- Unique salt is used automatically by the password hashing library.
- Secrets never appear in URLs.
- Credentials/tokens are never written to application logs.
- Production database/backups use encrypted storage provided by the host/platform where available.
- Backups transferred across networks use TLS/SSH-secured transport.
- Cryptographic random values use CSPRNG APIs, not `Math.random()` or predictable IDs.
- Token comparisons use constant-time primitives where relevant.
- Home-grown cryptography is prohibited.

---

## A05:2025 — Injection

### Mandatory controls

- DTO/schema validation at every external API boundary.
- Unknown/unexpected fields are rejected or stripped according to explicit DTO policy.
- PostgreSQL access uses ORM/query-builder parameter binding; string concatenation for SQL values is prohibited.
- Raw SQL requires documented justification and parameterized variables.
- Shell execution with user input is prohibited.
- File paths are generated server-side; client input may never become an arbitrary filesystem path.
- React's normal escaping is retained; dangerous HTML injection is prohibited unless content is sanitized by a reviewed sanitizer.
- No `eval`, dynamic Function construction, or untrusted template execution.
- Spreadsheet input is treated as data, never executable formulas/macros.
- CSV exports mitigate spreadsheet formula injection for cells beginning with dangerous formula prefixes.
- Log values are structured/sanitized to prevent log injection.

### Required attack tests

Test payload classes include SQL injection, stored/reflected XSS, path traversal, command injection strings, malformed JSON, oversized numbers, unexpected arrays/objects, and spreadsheet formulas.

---

## A06:2025 — Insecure Design

### Mandatory controls

- Security requirements are defined before implementation in this document.
- Threat modeling is revisited when adding external integrations, object storage, OAuth, payments, marketplace integrations, or autonomous actions.
- ML/Expert/TOPSIS results remain advisory and cannot directly mutate inventory.
- Sensitive business flows have limits and authorization checks.
- Data import follows a preview/validate/confirm lifecycle instead of blindly executing an uploaded file.
- Tenant isolation is a design invariant, not a controller-level afterthought.
- Security-sensitive decisions must have explicit negative-path tests.
- The system fails closed when tenant identity, permission, model provenance, or decision provenance cannot be established.

---

## A07:2025 — Authentication Failures

### Authentication baseline

For v1.0, authentication MUST use a secure server-controlled session design. The exact NestJS library may be selected during Week 2, but these invariants are frozen:

- authentication secrets are not stored in `localStorage` or `sessionStorage`;
- session/auth cookies use `Secure`, `HttpOnly`, and explicit `SameSite` attributes;
- prefer a host-only cookie with the `__Host-` prefix where deployment allows it;
- session identifiers have high cryptographic entropy;
- session ID is regenerated after authentication and privilege changes;
- logout revokes the server-side session and clears the browser cookie;
- sessions expire after defined idle/absolute limits;
- password changes/reset revoke existing sessions or require reauthentication;
- login error messages do not reveal whether an email address exists;
- login/reset endpoints have rate limits and abuse protection;
- reset tokens are random, short-lived, single-use, and stored in non-recoverable form where practical;
- sensitive role/permission changes require recent authentication;
- Platform Admin access MUST use MFA before it is enabled on an internet-facing production system. If MFA is not implemented by v1.0, internet-facing Platform Admin login remains disabled/restricted to a private administrative path.

### CSRF

If authentication uses cookies, every state-changing endpoint MUST be protected against CSRF using a framework-appropriate synchronizer-token or cookie-to-header pattern, with SameSite and Origin/Referer checks as defense in depth.

No state-changing business action may use `GET`.

---

## A08:2025 — Software or Data Integrity Failures

### Mandatory controls

- Protected deployment flow: production is updated only by the release pipeline or an explicitly authorized break-glass process.
- Release images/artifacts are immutable and identified by commit SHA/version/digest.
- Production containers do not write into application code directories.
- Uploaded files are stored outside the webroot and cannot overwrite application files.
- Database migrations are versioned and reviewed.
- ML model artifacts are never accepted from end users.
- `joblib`/pickle-based model artifacts are loaded only from a trusted build/training pipeline and must have expected metadata/checksum.
- Model version, artifact hash, training provenance, and feature schema are stored alongside deployed model metadata.
- A model checksum mismatch causes inference startup/load to fail closed.
- Backups include integrity verification and restore testing.
- Release tags SHOULD be signed or otherwise verifiably tied to the trusted CI artifact.

---

## A09:2025 — Security Logging and Alerting Failures

### Events that MUST be logged

- login success/failure;
- logout/session revocation;
- password reset initiation/completion;
- account lock/abuse threshold events;
- organization/member/role/permission changes;
- denied authorization attempts;
- suspected cross-tenant access attempts;
- import creation/validation/confirmation/failure;
- export/report generation;
- high-impact inventory adjustments;
- knowledge-rule/weight/model configuration changes;
- recommendation acceptance/rejection/modification;
- production configuration/security changes;
- service-to-service authentication failures;
- model integrity/load failure;
- unexpected server exceptions;
- rate-limit triggers and suspicious abuse patterns.

### Data that MUST NOT be logged

- plaintext passwords;
- password hashes;
- session IDs/auth cookies;
- access/refresh tokens;
- API keys/service secrets;
- encryption/signing keys;
- database passwords/connection strings;
- full uploaded business datasets;
- source code;
- unnecessary PII;
- confidential report contents.

Sensitive identifiers should be masked, hashed, or minimized where operationally possible.

### Log integrity

- Logs are structured.
- Every request has a correlation/request ID.
- User ID and organization ID may be logged where necessary for audit, but sensitive payload data is excluded.
- Application users cannot delete security/audit logs.
- Retention is defined and storage access is restricted.
- Alerting exists for repeated login failure, repeated authorization denial, service auth failure, and severe application exceptions.

---

## A10:2025 — Mishandling of Exceptional Conditions

### Mandatory controls

- Unexpected exceptions return a generic 5xx response and request ID.
- Stack traces, SQL errors, filenames, source paths, library versions, internal hostnames, and credentials are never returned to clients.
- Security checks fail closed when dependencies/timeouts/errors occur.
- Transactional business operations roll back on failure.
- Import failures cannot partially mutate accepted business data without explicit transactional/idempotent design.
- ML service timeout/failure produces `UNAVAILABLE`/`INSUFFICIENT_DATA` semantics rather than a fabricated prediction.
- Expert-system/TOPSIS processing must reject incomplete/invalid inputs rather than silently defaulting to dangerous values.
- External/internal HTTP calls have explicit connect/read timeouts.
- Retries are bounded and only used when operation semantics are safe/idempotent.
- Request bodies, files, query sizes, pagination, computation, and background jobs have bounded resource limits.
- Unhandled promise rejection/process crash behavior is monitored and container restart is controlled by the runtime.

---

# 6. OWASP API Security Controls

## 6.1 Public API inventory

- All externally supported routes live under a versioned namespace such as `/api/v1`.
- Every production endpoint has an owner/module and authentication classification.
- Deprecated endpoints are removed or explicitly tracked with a retirement date.
- Hidden/forgotten beta/debug APIs are prohibited.
- OpenAPI generated in CI is used for contract validation but is not necessarily published publicly.

## 6.2 BOLA prevention

Every endpoint receiving a resource ID MUST prove the caller is allowed to access that object.

Unsafe pattern:

```text
findById(resourceId)
```

Required semantic pattern:

```text
findByIdAndOrganization(resourceId, authenticatedOrganizationId)
```

or an equivalent repository/policy abstraction that cannot accidentally omit tenant scope.

## 6.3 Object-property authorization / mass assignment

- Request DTOs contain only writable fields.
- Entities/database models are never bound directly to incoming JSON.
- Fields such as `organization_id`, `role`, `permissions`, `created_by`, `is_platform_admin`, `model_version_id`, and audit fields cannot be user-controlled unless a dedicated authorized command explicitly allows it.
- Response DTOs explicitly select public fields; database entities are not blindly serialized.

## 6.4 Resource consumption limits

Mandatory limits include:

- global/per-user/per-IP API rate limiting;
- tighter limits on login, reset, import, analytics, forecasting, report/export, and decision-generation endpoints;
- maximum request body size;
- maximum upload size;
- maximum CSV/XLSX rows/cells;
- pagination maximums;
- query date-range limits where expensive;
- FastAPI compute timeout;
- background job concurrency limits;
- database statement/connection timeout where appropriate.

Exact numeric thresholds are benchmarked in staging and recorded in deployment configuration.

## 6.5 SSRF prevention

v1.0 SHOULD avoid generic "fetch URL" features. If any server-side outbound URL fetching is added:

- use explicit destination allowlists;
- allow only required schemes (normally HTTPS);
- resolve and validate destination IPs;
- deny localhost, link-local, RFC1918/private, metadata service, and internal network destinations unless explicitly required;
- revalidate redirects and limit redirect count;
- do not forward user credentials/headers to arbitrary destinations;
- use network egress controls where available.

---

# 7. Multi-Tenant Data Isolation Standard

Tenant isolation is a **release-critical security invariant**.

## 7.1 Data ownership

Every tenant-owned table MUST include or be unambiguously joined to `organization_id`.

Examples:

- stores;
- products;
- categories;
- suppliers;
- sales/sale items through sales;
- stock movements;
- inventory balances;
- import jobs;
- analysis runs;
- forecasts;
- diagnosis runs;
- decision cases/results;
- recommendations;
- reports/exports;
- audit events.

## 7.2 Authenticated tenant context

- User membership is loaded server-side.
- Selected organization must correspond to an active membership.
- The tenant context is propagated internally by trusted code, not trusted because it appears in a request body.
- Switching organizations is an explicit server-validated action.

## 7.3 Repository/service discipline

Tenant-owned repositories SHOULD make unscoped access difficult or impossible by design.

Preferred interface semantics:

```text
ProductRepository.forOrganization(orgId).findById(id)
```

instead of exposing unrestricted repository access throughout the codebase.

## 7.4 Database defense in depth

- Application DB role is not a PostgreSQL superuser.
- Database is not publicly accessible.
- Foreign-key/uniqueness constraints prevent accidental cross-tenant relation corruption where practical.
- PostgreSQL Row Level Security may be introduced as defense in depth after an ORM/connection-pooling compatibility spike. It MUST NOT be enabled in an unsafe partial configuration that can leak tenant context across pooled connections.

## 7.5 Leakage-safe errors

For an authenticated user requesting another tenant's resource, prefer a response that does not confirm the resource's existence (`404` is often appropriate), while still recording the denied attempt internally.

---

# 8. Authentication, Session, and Password Security

## 8.1 Password rules

- Minimum password length: 12 characters for normal local-password accounts unless product usability testing determines a stronger passphrase approach.
- Maximum accepted length must be high enough for passphrases (at least 64 characters) while preventing resource abuse.
- Do not require arbitrary composition rules that encourage predictable patterns.
- Allow paste/password managers.
- Passwords are checked against reasonable breached/common-password protections where feasible.
- Password never appears in analytics, logs, exception messages, emails, or URLs.

## 8.2 Session cookies

Production cookie baseline:

```text
Secure
HttpOnly
SameSite=Lax or Strict based on validated UX flow
Path=/
No Domain attribute when using __Host- cookie prefix
```

The session cookie name SHOULD use a host-scoped form such as:

```text
__Host-optibiz_session
```

## 8.3 Session lifecycle

- Rotate session identifier at login and privilege change.
- Revoke session on logout.
- Support revocation of all sessions after password reset/security event.
- Store only the minimum session data required.
- Server-side session records are protected from direct user access.
- Idle and absolute timeout values are defined before production deployment.

## 8.4 Account enumeration

Authentication/reset responses are semantically generic:

```text
If the account exists, further instructions have been sent.
```

Timing differences should not intentionally reveal account existence.

---

# 9. API and CORS Boundary

## 9.1 Preferred production topology

For v1.0, prefer a same-site/same-origin deployment through a reverse proxy where practical:

```text
https://app.example.com/        -> React static assets
https://app.example.com/api/v1  -> NestJS
```

This reduces unnecessary cross-origin exposure.

If frontend and API are on separate trusted origins, CORS MUST list the exact production frontend origins.

## 9.2 CORS

Prohibited:

```text
Access-Control-Allow-Origin: *
```

when credentials or sensitive APIs are involved.

Required:

- exact allowlist;
- only required HTTP methods;
- only required request headers;
- credentials enabled only if needed;
- reject/null untrusted origins;
- test hostile origins explicitly.

## 9.3 API secrets

- Browser requests do not contain permanent API keys.
- Internal service credentials never enter frontend bundles.
- API credentials never appear in query strings.
- Internal API tokens are rotated/revocable.

---

# 10. FastAPI Intelligence Service Security

The FastAPI service is internal-only.

### Required controls

- no public internet ingress;
- no browser CORS requirement;
- reachable only from NestJS/private runtime network;
- authenticated service-to-service calls using a dedicated credential/signature mechanism;
- `/docs`, `/redoc`, `/openapi.json` disabled in production unless separately protected on the internal network;
- strict Pydantic request/response validation;
- payload limits;
- compute timeouts;
- no arbitrary code execution or user-provided Python expressions;
- no generic filesystem path supplied by API clients;
- no arbitrary URL fetching;
- no direct business-table mutations;
- logs are redacted using the same rules as NestJS;
- model file locations are server-configured only.

### Model artifact security

Because Python pickle/joblib formats can execute code when deserializing malicious artifacts:

- never load model files uploaded by end users;
- load only artifacts generated by the trusted training/build pipeline;
- maintain artifact checksum (e.g. SHA-256), version, feature schema, model type, and provenance;
- verify expected checksum before loading;
- use read-only artifact storage at runtime where practical;
- reject unknown/unregistered model artifacts.

---

# 11. Data Confidentiality and Leakage Prevention

## 11.1 Data minimization

- Collect only data necessary for SaaS operation and intelligence features.
- Do not transmit customer/business datasets to third-party analytics/AI services by default.
- No cross-tenant benchmarking in v1.0.
- Support staff/platform admin access to tenant data is restricted, justified, and audited.

## 11.2 API response minimization

- Response DTOs return only fields required by the screen/use case.
- Internal IDs, hashes, credentials, internal notes, password metadata, secrets, and infrastructure metadata are excluded.
- Analytics endpoints do not expose raw rows when aggregates suffice.

## 11.3 Database

- PostgreSQL listens only on private/internal interfaces.
- Application uses a dedicated non-superuser DB account.
- Migration account may have higher permissions but is not used by normal runtime traffic.
- Production DB credentials differ from dev/test.
- Development/test must never use production data unless explicitly sanitized/anonymized.

## 11.4 Reports and exports

- Every export requires tenant authorization.
- Export requests are audit logged.
- Generated download objects are private.
- Temporary download links, if object storage is later used, are short-lived and scoped.
- Sensitive downloads use appropriate `Content-Disposition` and `Content-Type`.
- Confidential responses SHOULD use `Cache-Control: no-store` where browser/proxy caching is undesirable.

## 11.5 Backups

- Backups are encrypted at rest where platform support exists.
- Backup access is more restrictive than normal application access.
- Restore procedures are tested.
- Backup files are never stored under a public web directory.
- Backup/log retention is defined before v1.0 release.

---

# 12. Source Code, Secrets, and Build Artifact Protection

## 12.1 Source repository

- Production repository is private unless a deliberate open-source decision is made later.
- `.env` and local secrets are ignored by Git.
- Commit a `.env.example` containing names/placeholders only, never actual secrets.
- Secret scanning is enabled in CI/repository tooling where available.
- If a secret is committed, deleting the Git line is not sufficient: rotate/revoke the secret immediately and scrub history if required.
- `main` and release branches require passing status checks.
- Direct force-push to protected release branches is prohibited.

## 12.2 Vite/frontend warning

Any value compiled into a frontend bundle must be considered public.

In particular:

> Variables intentionally exposed by Vite to client code (commonly `VITE_*`) MUST NEVER contain secrets, private API keys, database credentials, internal service tokens, signing keys, or privileged configuration.

Only public configuration such as a public API base path may enter the frontend bundle.

## 12.3 Production source maps

- Browser-accessible production source maps are disabled by default.
- If source maps are required by an error-monitoring provider, upload them privately to that provider/build system and do not serve `.map` files publicly.
- Production test verifies representative `.map` URLs are unavailable publicly.

## 12.4 Backend/runtime source

Node/Python runtime code may necessarily exist inside private application images/containers, but it MUST NOT be exposed through HTTP/static file serving.

- Nginx/static root points only to compiled frontend `dist` assets.
- Backend project directories are not mounted into public web roots.
- `.git`, `.env`, source directories, package manifests, Python virtual environments, test reports, coverage output, logs, and CI artifacts are not web-served.
- Directory traversal is blocked by server configuration and application design.

## 12.5 Secrets at runtime

- Never hardcode secrets in source, Dockerfile `ARG`, image layers, Compose files committed to Git, or client bundles.
- Prefer a platform secret store/mounted secret mechanism in production.
- If environment variables are initially used, they are injected at runtime, not baked into images, and never printed by startup logs.
- CI uses masked secrets and least-privilege credentials.
- Prefer short-lived/OIDC deployment credentials when supported by the deployment platform.

---

# 13. Browser Security: Clickjacking, Redirection, XSS, and Security Headers

This section directly addresses the requirement that the OptiBiz website must not be visually overlaid/embedded by another website and must not be redirected to an attacker-controlled website.

## 13.1 Clickjacking / iframe embedding prevention

Production HTML responses MUST include:

```http
Content-Security-Policy: frame-ancestors 'none';
X-Frame-Options: DENY
```

`frame-ancestors 'none'` is the primary modern control. `X-Frame-Options: DENY` is retained for defense in depth/legacy compatibility.

OptiBiz pages MUST NOT rely on JavaScript "frame busting" as the primary protection.

Authentication cookies also use `SameSite` as additional defense.

### Acceptance test

Attempting to embed any authenticated or unauthenticated OptiBiz page inside an iframe hosted by an unrelated origin must be rejected by the browser.

## 13.2 Open redirect prevention

OptiBiz MUST NOT redirect based on an arbitrary user-provided full URL.

Prohibited examples:

```text
/login?next=https://evil.example
/redirect?url=https://evil.example
```

Preferred patterns:

- use a relative internal route only;
- use a short server-side route identifier mapped to an internal destination;
- if external redirects are ever required, use an exact scheme+host allowlist and show an explicit external-navigation confirmation where appropriate.

Validation requirements:

- normalize before validation;
- reject protocol-relative URLs such as `//evil.example`;
- reject encoded/obfuscated host tricks;
- reject unexpected schemes (`javascript:`, `data:`, `file:` etc.);
- do not construct `Location` from untrusted input;
- OAuth callback URLs, if OAuth is later added, use exact registered redirect URIs.

### Frontend navigation rule

Client code MUST NOT call `window.location`, `location.href`, router navigation, or equivalent using an untrusted query parameter without the same internal-route/allowlist validation.

## 13.3 Reverse tabnabbing

For external links opened with `target="_blank"`, use:

```html
rel="noopener noreferrer"
```

or framework behavior providing equivalent isolation.

## 13.4 Content Security Policy

Initial production CSP target (adjust only after testing and documented necessity):

```http
Content-Security-Policy:
  default-src 'self';
  base-uri 'none';
  object-src 'none';
  frame-ancestors 'none';
  form-action 'self';
  script-src 'self';
  style-src 'self';
  img-src 'self' data: blob:;
  font-src 'self';
  connect-src 'self';
  worker-src 'self' blob:;
  manifest-src 'self';
  upgrade-insecure-requests
```

If a separate API origin is required, only that exact HTTPS API origin is added to `connect-src`.

Avoid `unsafe-eval`. Avoid `unsafe-inline`; if truly required, prefer nonces/hashes and document the reason.

CSP should first be evaluated in staging and optionally `Content-Security-Policy-Report-Only` before enforcement, then enforced before production v1.0.

## 13.5 Mandatory HTTP security headers

Baseline:

```http
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
Cross-Origin-Opener-Policy: same-origin
```

`preload` MUST NOT be added to HSTS until every intended subdomain is confirmed HTTPS-ready and the operational implications are understood.

For sensitive API/download responses, add cache controls such as:

```http
Cache-Control: no-store
```

where caching is not appropriate.

---

# 14. File Import Security (CSV/XLSX)

File import is a high-risk boundary and must be treated as untrusted content.

## 14.1 Allowed formats

v1.0 allowlist:

- `.csv`
- `.xlsx`

Explicitly reject executable/script formats and macro-enabled spreadsheet formats such as `.xlsm`.

## 14.2 Validation

- Validate extension and detected file signature/content type; never trust browser `Content-Type` alone.
- Generate server-side random storage filename; never use the client filename as a filesystem path.
- Sanitize the original filename only for display/audit metadata.
- Enforce upload byte-size limit.
- Enforce row/cell/sheet limits.
- XLSX processing includes limits against decompression/ZIP bombs.
- Formulas/macros are not executed.
- External links/relationships are not followed by the server.
- Parsing runs with bounded CPU/memory/time.
- Malformed documents fail safely.

## 14.3 Storage

- Uploaded files are stored outside the webroot/private object storage.
- Upload directories are non-executable.
- Uploaded files cannot overwrite application/source/configuration files.
- Raw imports are deleted after the defined retention period when no longer required.
- Download of a raw import, if offered at all, requires the original tenant's authorization.

## 14.4 Import transaction model

```text
Upload -> Quarantine/Private Storage -> Parse -> Validate -> Preview -> User Confirm -> Transactional Import
```

No business mutation occurs before explicit confirmation.

Import confirmation is idempotent to prevent duplicated sales/inventory records from retries.

## 14.5 Spreadsheet formula injection

When OptiBiz exports CSV/XLSX, user-controlled text beginning with spreadsheet formula triggers such as `=`, `+`, `-`, or `@` must be safely encoded/escaped according to the export library and target format so that opening the file does not execute attacker-controlled spreadsheet formulas.

---

# 15. Input Validation and Output Encoding Standard

## 15.1 NestJS

Use global validation with strict DTO behavior. Desired semantics:

- whitelist known DTO fields;
- reject forbidden/non-whitelisted properties for security-sensitive commands;
- transform only with explicit known types;
- validate UUIDs/enums/ranges/dates;
- set bounded string/array lengths;
- validate business invariants in application services, not only syntax in DTOs.

## 15.2 FastAPI

- Pydantic models define every accepted request/response shape.
- Extra/unknown fields are rejected for security-sensitive contracts.
- Numeric arrays/datasets have bounds.
- NaN/Infinity handling is explicit.
- Feature schema/version is validated before inference.

## 15.3 Frontend

Frontend validation improves UX only. It is not a security boundary. All important validation is repeated server-side.

---

# 16. Database Security

- PostgreSQL is private-network only.
- No public `5432` exposure in production.
- Runtime app DB account is non-superuser and cannot create roles/databases.
- Migration execution uses a separately controlled credential if elevated rights are required.
- Parameterized ORM/query bindings are mandatory.
- Database connection uses TLS when crossing hosts/networks where supported/required.
- Database backups are encrypted and access-controlled.
- Production data is not copied to developer machines without an approved sanitization process.
- Database errors are not returned raw to clients.
- Destructive migrations require backup/rollback planning.

---

# 17. Container and Infrastructure Hardening

## 17.1 Network exposure

Public:

```text
80/tcp  -> redirect to HTTPS only
443/tcp -> reverse proxy/application
```

Private only:

```text
NestJS internal upstream port
FastAPI port
PostgreSQL 5432
metrics/logging endpoints
```

## 17.2 Containers

Production containers SHOULD:

- run as non-root;
- use minimal trusted base images;
- use multi-stage builds;
- not mount Docker socket;
- not run privileged;
- drop unnecessary Linux capabilities;
- use read-only root filesystem where application compatibility allows;
- mount only explicit writable data directories;
- have CPU/memory/process limits;
- contain no development tools not required at runtime;
- have a healthcheck that exposes no secrets.

## 17.3 Application-code immutability / anti-defacement

To reduce website defacement or runtime code replacement:

- production application image is immutable;
- application code directories are read-only at runtime where practical;
- upload/import directories are physically/logically separate from application code/static roots;
- runtime service account cannot modify deployed frontend/backend source/build assets;
- deployment occurs through authenticated CI/CD using versioned artifacts;
- manual editing of production web files is prohibited outside documented break-glass incident response;
- integrity/digest of deployed image is recorded with the release.

---

# 18. Error Handling and Information Disclosure

Public errors MUST NOT include:

- stack traces;
- SQL statements;
- database table/schema names where unnecessary;
- server filesystem paths;
- environment variables;
- secret names/values;
- dependency versions except where intentionally public;
- internal IP/hostnames;
- model artifact paths;
- private service URLs.

Example public response:

```json
{
  "error": "INTERNAL_ERROR",
  "message": "The request could not be completed.",
  "requestId": "..."
}
```

Full exception context is recorded only in protected server-side logs, with secret/payload redaction.

404/403 behavior should avoid unnecessary existence disclosure across tenants.

---

# 19. Rate Limiting and Abuse Protection

At minimum apply policies to:

- login;
- password reset;
- invitation/resend;
- import upload/validation;
- forecast generation;
- recommendation/decision generation;
- reports/exports;
- analytics-heavy endpoints;
- public health endpoints if internet reachable.

Use layered keys where appropriate:

```text
IP + account + organization + endpoint class
```

Do not rely exclusively on IP because shared/NAT networks and distributed attacks exist.

Rate-limit responses must not leak sensitive state.

---

# 20. CI/CD and DevSecOps Security Gates

Every pull request/release pipeline SHOULD contain the following relevant stages.

## 20.1 Pre-merge

```text
Format
Lint
Typecheck
Unit tests
Security-focused tests
Dependency install from lockfile
Secret scan
SAST / CodeQL-style analysis
Dependency vulnerability scan
```

## 20.2 Build/release candidate

```text
Frontend build
NestJS production build
FastAPI/package verification
Container build
Container vulnerability scan
SBOM generation where supported
Integration tests
E2E tests
Tenant isolation suite
API authorization suite
Security header/config tests
```

## 20.3 Staging security verification

- DAST baseline scan (OWASP ZAP or equivalent);
- CSP/header verification;
- TLS verification;
- public port scan;
- unauthenticated endpoint inventory;
- open redirect tests;
- clickjacking iframe test;
- CORS hostile-origin test;
- CSRF test;
- source-map/public-file exposure tests;
- upload abuse tests;
- cross-tenant authorization tests.

## 20.4 Production release gate

Production deployment is blocked when:

- any Critical exploitable finding remains;
- any High exploitable finding remains without documented proof of non-applicability;
- tenant isolation test fails;
- auth/authorization negative test fails;
- public secrets/source maps/internal service exposure is detected;
- database or FastAPI is publicly reachable;
- required security headers are absent;
- open redirect/clickjacking tests fail;
- backup/restore prerequisite for release is unmet;
- production secrets are known to have been committed/leaked and not rotated.

---

# 21. Security Test Matrix for v1.0

The following are mandatory acceptance tests.

| ID | Test | Expected result |
|---|---|---|
| SEC-T001 | Unauthenticated private API request | `401` |
| SEC-T002 | Tenant A reads Tenant B object by ID | blocked; no data leakage |
| SEC-T003 | Tenant A updates/deletes Tenant B object | blocked |
| SEC-T004 | Staff calls Owner-only endpoint | `403`/denied |
| SEC-T005 | Client submits `organization_id` of another tenant | ignored/rejected; no scope change |
| SEC-T006 | Client mass-assigns role/admin fields | rejected/ignored safely |
| SEC-T007 | SQL injection payload | no injection; validated/parameterized |
| SEC-T008 | Stored/reflected XSS payload | rendered inert/encoded |
| SEC-T009 | CSRF state-changing request | rejected |
| SEC-T010 | Evil CORS origin with credentials | rejected/no ACAO authorization |
| SEC-T011 | OptiBiz page embedded in foreign iframe | browser blocks framing |
| SEC-T012 | `next=https://evil.example` redirect attempt | external redirect rejected |
| SEC-T013 | Protocol-relative redirect `//evil.example` | rejected |
| SEC-T014 | Malicious `javascript:` navigation input | rejected |
| SEC-T015 | `.env` HTTP request | not served |
| SEC-T016 | `.git/HEAD` HTTP request | not served |
| SEC-T017 | backend source-path request | not served |
| SEC-T018 | production `.map` request | not publicly served |
| SEC-T019 | production Swagger/FastAPI docs request | disabled/protected |
| SEC-T020 | direct public FastAPI connection | unreachable |
| SEC-T021 | direct public PostgreSQL connection | unreachable |
| SEC-T022 | oversized API request | rejected with bounded processing |
| SEC-T023 | oversized CSV/XLSX | rejected |
| SEC-T024 | renamed executable pretending to be spreadsheet | rejected by allowlist/content checks |
| SEC-T025 | macro-enabled `.xlsm` upload | rejected |
| SEC-T026 | XLSX decompression-bomb test | rejected/bounded |
| SEC-T027 | path traversal filename | cannot alter/read arbitrary path |
| SEC-T028 | uploaded file attempts overwrite application file | impossible by storage architecture |
| SEC-T029 | sensitive values in application logs | absent/redacted |
| SEC-T030 | production stack trace trigger | generic response only |
| SEC-T031 | login brute-force simulation | throttled |
| SEC-T032 | password reset token reuse | rejected |
| SEC-T033 | logged-out session reuse | rejected |
| SEC-T034 | modified/untrusted model artifact | integrity check fails closed |
| SEC-T035 | FastAPI request without internal service auth | rejected |
| SEC-T036 | CSV export formula payload | escaped/safe in spreadsheet |
| SEC-T037 | recommendation failure/ML timeout | no fabricated result; explicit unavailable state |
| SEC-T038 | security header scan | all mandatory headers present |
| SEC-T039 | HTTPS/HSTS validation | pass |
| SEC-T040 | dependency/container/SAST release scans | no blocking findings |

---

# 22. Security Headers Acceptance Baseline

Production HTML response must be compatible with at least:

```text
Content-Security-Policy             present and enforced
frame-ancestors                    'none'
X-Frame-Options                    DENY
X-Content-Type-Options              nosniff
Strict-Transport-Security           present on HTTPS
Referrer-Policy                     present
Permissions-Policy                  restrictive
```

A security-header regression test SHOULD be automated against staging/production smoke tests.

---

# 23. Redirect Safety Standard

Any feature that needs "return to previous page" MUST use one of:

1. predefined internal route name/ID;
2. validated relative path beginning with a single `/` and resolving inside the application;
3. server-side allowlist entry.

The validation MUST reject:

```text
https://external.example
http://external.example
//external.example
\\external.example
javascript:...
data:...
file:...
encoded equivalents that normalize to an external destination
```

Redirect checks occur after canonicalization/normalization.

---

# 24. Audit Trail Security

Audit records should contain:

- event type;
- timestamp;
- actor user ID;
- organization ID;
- target type/ID;
- success/failure;
- safe metadata/diff summary;
- request/correlation ID;
- source IP/user-agent when appropriate and legally acceptable.

Audit records MUST NOT contain credentials, raw passwords, tokens, or entire confidential payloads.

Application-level users cannot directly edit/delete audit logs through normal product APIs.

---

# 25. Observability and Security Alerts

Minimum alerts/operational signals before production:

- abnormal repeated login failures;
- repeated 401/403/tenant-scope violations;
- service-to-service authentication failures;
- repeated import parser failures/oversized requests;
- unexpected spike in 5xx responses;
- model artifact integrity failure;
- database connectivity/authentication failure;
- storage/disk exhaustion risk;
- application restart/crash loop;
- security scanner/dependency alert on release branch.

Alert payloads must themselves be redacted.

---

# 26. Incident Response Minimum Plan

If a possible breach/secret leak is detected:

1. stop or isolate the affected deployment/service if active exploitation is suspected;
2. preserve relevant logs/evidence;
3. revoke affected sessions/tokens;
4. rotate exposed passwords/API keys/DB credentials/signing/service secrets;
5. assess affected tenants/data/time range;
6. patch the root cause;
7. validate clean build/dependencies/artifacts;
8. restore/redeploy from trusted artifacts if integrity is uncertain;
9. execute focused regression/security tests;
10. document the incident and remediation.

A leaked secret is treated as compromised even if there is no evidence it has been used.

---

# 27. Secure Development Rules

Developers MUST NOT:

- hardcode passwords/tokens/API keys;
- trust frontend role/tenant fields;
- use unrestricted raw SQL string concatenation;
- expose exception stack traces to clients;
- log authorization headers/cookies;
- serve upload directories publicly;
- use user-provided filesystem paths;
- create arbitrary redirect endpoints;
- add wildcard CORS for convenience in production;
- expose Postgres/FastAPI to the internet;
- use `eval` on untrusted input;
- deserialize user-supplied pickle/joblib artifacts;
- disable TLS verification for production outbound connections;
- bypass security checks because an endpoint is "internal" without service authentication/network restriction;
- commit `.env` or production credentials;
- manually patch production code without documenting a break-glass incident.

---

# 28. Week 2 Security Foundation Requirements

Week 2 repository/foundation work MUST establish the security skeleton early rather than defer it until Week 15.

### Repository

- [ ] `.gitignore` covers `.env*` except safe `.env.example`, build output, logs, coverage, private artifacts.
- [ ] `.env.example` contains placeholders only.
- [ ] dependency lockfiles committed.
- [ ] secret scanning enabled/CI check added.
- [ ] protected `main`/release rules planned.

### React/Vite

- [ ] no secrets in `VITE_*` variables.
- [ ] production source maps disabled publicly.
- [ ] centralized API client.
- [ ] no token storage in localStorage/sessionStorage.
- [ ] external links use safe `noopener` behavior.

### NestJS

- [ ] global DTO validation.
- [ ] global exception filter with production-safe errors.
- [ ] request correlation ID.
- [ ] secure auth/session foundation.
- [ ] CSRF strategy frozen if cookie auth used.
- [ ] rate limiter foundation.
- [ ] strict CORS configuration by environment.
- [ ] security headers/Helmet-equivalent configured and tested.
- [ ] authorization guard/policy architecture.
- [ ] tenant context abstraction.
- [ ] audit logger interface.

### FastAPI

- [ ] internal network only.
- [ ] production docs disabled.
- [ ] internal service authentication.
- [ ] strict Pydantic contracts.
- [ ] safe error handler.
- [ ] bounded request size/compute strategy.

### PostgreSQL

- [ ] private network only.
- [ ] separate runtime credentials.
- [ ] no superuser runtime account.
- [ ] tenant-owned data model includes organization ownership.
- [ ] migration permissions separated where practical.

### Docker / Compose

- [ ] only intended local dev ports published.
- [ ] production Compose/deployment does not publish DB/FastAPI.
- [ ] non-root runtime images planned.
- [ ] no secret baked in Dockerfiles/images.
- [ ] upload/storage directories separated from code.

### CI

- [ ] format/lint/typecheck/tests.
- [ ] dependency scan.
- [ ] secret scan.
- [ ] SAST baseline.
- [ ] build reproducibility using lockfiles.

---

# 29. Pre-Production Security Freeze Checklist

v1.0 cannot be marked production-ready until all applicable items pass.

## Identity & Access

- [ ] authentication negative tests pass;
- [ ] session lifecycle tests pass;
- [ ] CSRF protection verified;
- [ ] RBAC matrix verified;
- [ ] all cross-tenant tests pass;
- [ ] Platform Admin is MFA-protected or not exposed publicly.

## Data

- [ ] sensitive logs redacted;
- [ ] database private;
- [ ] backups protected and restore tested;
- [ ] report/export authorization verified;
- [ ] no production data in test fixtures/repository.

## Browser/Web

- [ ] HTTPS only;
- [ ] CSP enforced;
- [ ] `frame-ancestors 'none'`;
- [ ] `X-Frame-Options: DENY`;
- [ ] open redirects impossible under tests;
- [ ] CORS locked down;
- [ ] production source maps not public;
- [ ] `.env`/`.git`/backend source not public.

## API

- [ ] endpoint inventory complete;
- [ ] Swagger/internal docs protected or disabled;
- [ ] rate limiting validated;
- [ ] object/function/property authorization tests pass;
- [ ] request limits validated;
- [ ] FastAPI service is private and authenticated.

## Uploads

- [ ] only CSV/XLSX accepted;
- [ ] size/row/cell/decompression limits pass;
- [ ] no application overwrite/path traversal;
- [ ] private storage;
- [ ] formula-injection-safe exports.

## Supply Chain / Deployment

- [ ] SAST clean of release-blocking findings;
- [ ] dependency scan clean of release-blocking findings;
- [ ] container scan clean of release-blocking findings;
- [ ] secret scan clean;
- [ ] production artifact digest recorded;
- [ ] deployment performed from trusted CI artifact.

## Operational

- [ ] security logging enabled;
- [ ] alerts configured;
- [ ] generic production errors confirmed;
- [ ] incident-response contact/process documented;
- [ ] health endpoint reveals no secrets/internals.

---

# 30. Security Definition of Done

A feature is not complete solely because its happy path works.

For every security-sensitive feature, Definition of Done includes:

```text
Functional behavior
+ input validation
+ authentication
+ authorization
+ tenant isolation
+ safe error handling
+ security logging where appropriate
+ abuse/resource limits where relevant
+ negative tests
+ no secret/data leakage
```

Examples:

### Product endpoint

Not complete until another tenant cannot read/update/delete it.

### Import endpoint

Not complete until malicious/oversized/invalid files are safely rejected and cannot overwrite server files.

### Recommendation endpoint

Not complete until organization ownership and all source input provenance are verified.

### Login

Not complete until brute-force protections, safe errors, secure cookies/session lifecycle, and CSRF policy are verified.

---

# 31. Frozen Security Decisions for v1.0

The following are considered frozen unless a documented architecture/security review changes them:

1. NestJS is the only public application API boundary.
2. FastAPI is internal-only and service-authenticated.
3. PostgreSQL is private-network only.
4. Tenant access is deny-by-default and server-enforced.
5. Client-supplied tenant identifiers never establish authorization.
6. Authentication secrets are not stored in browser localStorage/sessionStorage.
7. Cookie-based authenticated state requires CSRF defense.
8. Production HTTPS is mandatory.
9. Production CSP blocks framing with `frame-ancestors 'none'`.
10. `X-Frame-Options: DENY` is also sent.
11. Arbitrary user-controlled external redirects are prohibited.
12. Production source maps are not public.
13. `.env`, `.git`, backend source, logs, and internal artifacts are not web-served.
14. Secrets are injected at runtime and never compiled into frontend bundles/images/repository.
15. CSV/XLSX imports are private, validated, bounded, and stored outside the webroot.
16. Uploaded files can never overwrite application code.
17. Runtime application code/artifacts are immutable where practical.
18. Passwords use modern password hashing (Argon2id preferred).
19. ML model artifacts must be trusted, versioned, and integrity-checked; user-uploaded pickle/joblib is forbidden.
20. Security logging excludes secrets and confidential payloads.
21. Critical/High exploitable security findings block production release.
22. Cross-tenant authorization failure blocks production release.
23. Clickjacking/open-redirect/security-header failures block production release.
24. Deployment is from a trusted, versioned CI artifact rather than manual production file edits.

---

# 32. References

Authoritative security references used for this baseline:

- OWASP Top 10:2025 — https://top10.owasp.org/2025/
- OWASP API Security Top 10:2023 — https://api-security.owasp.org/editions/2023/en/0x11-t10/
- OWASP Application Security Verification Standard — https://owasp.org/www-project-application-security-verification-standard/
- OWASP Cheat Sheet Series — https://cheatsheetseries.owasp.org/
- Clickjacking Defense Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Clickjacking_Defense_Cheat_Sheet.html
- Content Security Policy Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html
- Unvalidated Redirects and Forwards Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html
- REST Security Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html
- Password Storage Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- CSRF Prevention Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
- File Upload Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- Secrets Management Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html
- Logging Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
- HTTP Headers Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html

---

## 33. Relationship to Week 2

Week 2 implementation must treat this document as a design constraint alongside `PRD.md` and `design.md`.

The intended sequence is:

```text
PRD.md
  -> what the product must do

design.md
  -> how the product is architected

security.md
  -> security invariants every architecture/feature must preserve

Week 2 implementation
  -> repository + runtime foundation that enforces those invariants from day one
```

Security hardening is therefore **not deferred to Week 15**. Week 15 validates and hardens controls that must already begin in Week 2.
