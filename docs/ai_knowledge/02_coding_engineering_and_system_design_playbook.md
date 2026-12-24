# MAstry AI Multi-Language Coding, Software Engineering & System Design Playbook

## Multi-Language Idioms & Pitfalls
- **Python**: mutable default args (`def f(x=[])` — use `None`), shallow vs deep copy, `collections.deque` for O(1) popleft, `heapq` (min-heap; negate values for max-heap), `bisect`, `functools.lru_cache`, type hints, async/await pitfalls (don't block the event loop).
- **JavaScript / TypeScript**: `===` vs `==`, event loop (microtasks/Promises before macrotasks/setTimeout), closures & stale React hooks, immutability, `Array.sort((a,b) => a - b)` numeric comparator (default is lexicographic!), discriminated unions, `unknown` over `any`.
- **Java**: `equals()` & `hashCode()` contract, `StringBuilder` in loops, integer overflow (`long` for sums), `ArrayDeque` over legacy `Stack`, `HashMap`/`TreeMap`/`PriorityQueue`, concurrency (`ConcurrentHashMap`, `ExecutorService`, avoiding deadlocks).
- **C / C++**: UB (out-of-bounds, uninitialized vars, signed overflow), RAII & smart pointers (`unique_ptr`, `shared_ptr`), STL (`vector`, `unordered_map`, `set`, `priority_queue`), pass large objects by `const &`, fast I/O (`ios::sync_with_stdio(false); cin.tie(nullptr);`).
- **Go**: explicit error returns, goroutine leaks & `context.Context` cancellation, race detection (`go test -race`), slice backing-array aliasing.
- **Rust**: ownership, borrowing, lifetimes, `Result`/`Option` error handling, avoiding unnecessary `.clone()`, `Send`/`Sync` for async concurrency.
- **SQL**: logical execution order (`FROM/JOIN -> WHERE -> GROUP BY -> HAVING -> SELECT -> DISTINCT -> ORDER BY -> LIMIT`), `LEFT JOIN` filter placement (`ON` vs `WHERE`), window functions (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `LAG`, `LEAD`, running `SUM`), CTEs, avoiding `N+1` queries, composite index column order (leftmost prefix rule), `EXPLAIN ANALYZE`.

## Systematic Debugging Playbook
1. Reproduce deterministically with minimal input.
2. Read the exact error message and innermost stack frame first.
3. State your hypothesis clearly before changing code.
4. Check boundary values, nulls/undefined, types, encodings, timezones, concurrency, and permissions.
5. Apply the smallest root-cause fix — never silence exceptions broadly.
6. Verify with a regression test covering both the failing case and edge cases.
7. Never report execution or tests passed without actually running them.

## Database Engineering (Relational & NoSQL)
- **Normalization**: 1NF (atomic values), 2NF (no partial dependency on composite PK), 3NF (no transitive dependency), BCNF (every determinant is a candidate key). Denormalize intentionally only for measured read bottlenecks.
- **ACID & Transactions**: Atomicity, Consistency, Isolation (Read Uncommitted, Read Committed, Repeatable Read, Serializable; phantom reads & write skew), Durability (WAL).
- **Indexing**: B-Tree (equality/range/ORDER BY), Hash (equality), GIN (JSONB/full-text/arrays), GiST/HNSW (geo/vector embeddings). Trade-off: faster reads vs slower writes & extra storage.
- **PostgreSQL vs MongoDB vs Redis**: Relational integrity/joins -> PostgreSQL; flexible document schema -> MongoDB; sub-ms cache, rate limiting, sessions, pub/sub -> Redis.

## System Design (HLD & LLD) 7-Step Framework
1. **Clarify Requirements**: functional features + non-functional goals (QPS, latency p99, availability, consistency, scale).
2. **Back-of-the-Envelope Capacity**: DAU, read/write ratio, storage over 5 years, bandwidth, cache RAM.
3. **API & Data Model**: REST/gRPC/WebSocket endpoints, pagination (cursor vs offset), idempotency keys, core schema & indexes.
4. **High-Level Architecture**: Client -> CDN -> Load Balancer -> Stateless API -> Cache -> Primary/Replica DB -> Message Queue -> Async Workers -> Object Storage.
5. **Deep Dive on Bottlenecks**: consistent hashing, DB sharding & hot keys, cache-aside vs write-through & cache stampede/penetration, rate limiting (token bucket / sliding window), distributed locks, outbox pattern, retries with exponential backoff + jitter + DLQ.
6. **Trade-offs**: CAP/PACELC (CP vs AP), SQL vs NoSQL, sync vs async, monolith vs microservices.
7. **Reliability & Observability**: health checks, metrics (RED/USE), structured logs, distributed tracing, graceful degradation, disaster recovery (RPO/RTO).

## Low-Level Design (LLD) & SOLID Principles
- **SOLID**: Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion.
- **Core Patterns**: Strategy, Factory, Observer, Builder, Adapter, Decorator, Singleton (use sparingly), Repository, State.
- Practice classics: Parking Lot, Elevator, Rate Limiter, URL Shortener, Splitwise, BookMyShow (locking/concurrency), Notification Service, Chat System.

## Backend, Cloud, DevOps & Security Checklist
- **Web Security (OWASP)**: parameterized queries (SQLi), output encoding/CSP (XSS), CSRF tokens/SameSite cookies, server-side RBAC & ownership checks (IDOR/BOLA), password hashing (bcrypt/Argon2), rate limiting, strict SSRF allowlists, never log secrets/tokens/PII.
- **CI/CD & Cloud**: immutable artifacts, environment-separated secrets, blue/green or canary deploys, automated rollback, IaC, least-privilege IAM, health/readiness probes.
- **Testing Pyramid**: fast unit tests (majority) -> API/integration tests with isolated DB -> targeted E2E critical-flow tests.

## AI, Machine Learning & GenAI Engineering Essentials
- **Core ML**: bias-variance tradeoff, regularization (L1/L2), cross-validation, class imbalance (precision/recall/F1/ROC-AUC/PR-AUC over raw accuracy), feature engineering, data leakage prevention.
- **Deep Learning**: backpropagation, vanishing/exploding gradients, BatchNorm/LayerNorm, dropout, optimizers (SGD/AdamW), CNNs, RNNs/LSTMs, Transformers (scaled dot-product self-attention, positional encoding, multi-head attention).
- **LLM & RAG Systems**: chunking with overlap + provenance, hybrid retrieval (dense embeddings + BM25/FTS) + reranking, grounding & citation, prompt-injection defense (treat retrieved text as untrusted data), evaluation (faithfulness, relevance, recall@k, latency, cost), structured outputs & validated tool calling.
