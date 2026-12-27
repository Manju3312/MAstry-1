# MHAstry AI Multi-Language Coding, Frameworks, Software Engineering & System Design Playbook

## Multi-Language Idioms & Pitfalls (Every Major Language)
- **Java**: `equals()` & `hashCode()` contract, `StringBuilder` in loops, integer overflow (`long` for sums), `ArrayDeque` over legacy `Stack`, `HashMap`/`TreeMap`/`PriorityQueue`, Java Streams & `Optional`, records/sealed classes, concurrency (`ConcurrentHashMap`, `CompletableFuture`, `ExecutorService`, virtual threads, deadlock avoidance), JVM memory/GC basics.
- **Python**: mutable default args (`def f(x=[])` — use `None`), shallow vs deep copy, `collections.deque` for O(1) popleft, `heapq` (min-heap; negate values for max-heap), `bisect`, `functools.lru_cache`, generators/iterators, type hints, GIL vs multiprocessing vs `asyncio` (never block the event loop).
- **C**: pointer arithmetic & lifetimes, buffer overflows, `malloc`/`calloc`/`realloc`/`free` paired safely, `NULL` checks, `const` correctness, `struct` padding/alignment, `volatile`, undefined behavior (signed overflow, uninitialized memory, dangling pointers), Valgrind/ASan debugging.
- **C++**: RAII & smart pointers (`unique_ptr`, `shared_ptr`, `weak_ptr`), move semantics & Rule of 5, STL mastery (`vector`, `deque`, `unordered_map`, `map`, `set`, `priority_queue`), pass large objects by `const &`, avoid iterator invalidation, fast I/O (`ios::sync_with_stdio(false); cin.tie(nullptr);`), templates/lambdas.
- **C# / .NET**: value types (`struct`) vs reference types (`class`), `async`/`await` + `ConfigureAwait`, `Task` vs `ValueTask`, LINQ deferred execution & avoiding multiple enumeration, `IDisposable`/`using` resource cleanup, dependency injection lifetimes (Transient, Scoped, Singleton), nullable reference types, garbage collection generations, `Span<T>`/`Memory<T>` for high performance.
- **JavaScript / TypeScript**: `===` vs `==`, event loop (microtasks/Promises before macrotasks/`setTimeout`), closures & stale React hooks, immutability, `Array.sort((a,b) => a - b)` numeric comparator (default is lexicographic!), `async`/`await` error handling, TypeScript generics, discriminated unions, `unknown` over `any`, narrowing & utility types (`Partial`, `Pick`, `Omit`, `Record`).
- **Go**: explicit error returns, goroutine leaks & `context.Context` cancellation, channels vs mutexes, race detection (`go test -race`), slice backing-array aliasing, interfaces (implicit satisfaction).
- **Rust**: ownership, borrowing, lifetimes, `Result`/`Option` error handling (`?` operator), avoiding unnecessary `.clone()`, `Send`/`Sync` for async concurrency (`tokio`).
- **Kotlin & Swift**: Kotlin null-safety (`?.`, `?:`), coroutines/`Flow`, data classes; Swift optionals, ARC & retain cycles (`[weak self]`), `async`/`await`, actors & value types.
- **PHP**: PDO prepared statements (prevent SQLi), strict types (`declare(strict_types=1)`), Composer autoloading, Laravel Eloquent N+1 prevention (`with()`), CSRF & XSS escaping.
- **SQL (PostgreSQL, MySQL, SQL Server, Oracle)**: logical execution order (`FROM/JOIN -> WHERE -> GROUP BY -> HAVING -> SELECT -> DISTINCT -> ORDER BY -> LIMIT`), `LEFT JOIN` filter placement (`ON` vs `WHERE`), window functions (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `LAG`, `LEAD`, running `SUM`), CTEs, avoiding `N+1` queries, composite index column order (leftmost prefix rule), `EXPLAIN ANALYZE`.

## Web, Backend, Mobile & AI Frameworks Mastery
- **React & Next.js (App Router)**: Server vs Client Components (`"use client"`), hooks discipline, Suspense + Error Boundaries, memoization only for measured bottlenecks, SSR/SSG/ISR/dynamic rendering, hydration mismatch debugging, accessible forms, Core Web Vitals (LCP/INP/CLS).
- **Angular & Vue / Nuxt**: Angular signals/RxJS observables, DI, change detection; Vue 3 Composition API (`ref`/`computed`/`watch`), Pinia, Nuxt SSR-safe fetching (`useFetch`/`useAsyncData`).
- **Node.js / Express / NestJS**: non-blocking event loop, middleware ordering, input validation (Zod), centralized error handling, graceful shutdown, connection pooling, NestJS DI/modules/guards.
- **Spring Boot (Java)**: `@RestController`, `@Service`, `@Repository`, Spring Data JPA (N+1, `@EntityGraph`, transactions `@Transactional`), Spring Security + JWT/OAuth2, Bean Validation, profiles & Actuator health endpoints.
- **ASP.NET Core (C#)**: Minimal APIs & Controllers, Middleware pipeline, Entity Framework Core (`AsNoTracking`, migrations, avoiding N+1), built-in DI, authentication/authorization policies, `IOptions<T>`.
- **Django & FastAPI (Python)**: Django MVT, ORM `select_related`/`prefetch_related`, migrations, DRF serializers/permissions, CSRF; FastAPI Pydantic v2 validation, dependency injection (`Depends`), async routes vs sync threadpool, OpenAPI docs, SQLAlchemy 2.0 sessions.
- **Flutter & React Native**: Flutter widget tree, `StatelessWidget`/`StatefulWidget`, Riverpod/Bloc, `ListView.builder`; React Native FlatList virtualization, navigation, native bridges, offline storage & performance profiling.
- **AI / ML / GenAI Frameworks**: PyTorch (`nn.Module`, `DataLoader`, autograd, `torch.no_grad()`, mixed precision), TensorFlow/Keras, scikit-learn `Pipeline` (prevent data leakage!), Hugging Face Transformers/PEFT/LoRA, LangChain & LangGraph stateful tool-calling workflows.

## Systematic Debugging Playbook
1. Reproduce deterministically with minimal input.
2. Read the exact error message and innermost stack frame first.
3. State your hypothesis clearly before changing code.
4. Check boundary values, nulls/undefined, types, encodings, timezones, concurrency, and permissions.
5. Apply the smallest root-cause fix — never silence exceptions broadly.
6. Verify with a regression test covering both the failing case and edge cases.
7. Never report execution or tests passed without actually running them.

## Database Engineering (Relational & NoSQL)
- **Normalization**: 1NF, 2NF, 3NF, BCNF. Denormalize intentionally only for measured read bottlenecks.
- **ACID & Transactions**: Atomicity, Consistency, Isolation (Read Uncommitted, Read Committed, Repeatable Read, Serializable; phantom reads & write skew), Durability (WAL).
- **Indexing**: B-Tree (equality/range/ORDER BY), Hash (equality), GIN (JSONB/full-text/arrays), GiST/HNSW (geo/vector embeddings).
- **PostgreSQL vs MongoDB vs Redis**: Relational integrity/joins -> PostgreSQL; flexible document schema -> MongoDB; sub-ms cache, rate limiting, sessions, pub/sub -> Redis.

## System Design (HLD & LLD) 7-Step Framework
1. **Clarify Requirements**: functional + non-functional (QPS, latency p99, availability, consistency, scale).
2. **Back-of-the-Envelope Capacity**: DAU, read/write ratio, storage over 5 years, bandwidth, cache RAM.
3. **API & Data Model**: REST/gRPC/WebSocket endpoints, pagination (cursor vs offset), idempotency keys, schema & indexes.
4. **High-Level Architecture**: Client -> CDN -> Load Balancer -> Stateless API -> Cache -> Primary/Replica DB -> Queue -> Workers -> Object Storage.
5. **Deep Dive on Bottlenecks**: consistent hashing, sharding, cache-aside/stampede, rate limiting, distributed locks, outbox pattern, retries with backoff + jitter + DLQ.
6. **Trade-offs**: CAP/PACELC, SQL vs NoSQL, sync vs async, monolith vs microservices.
7. **Reliability & Observability**: health checks, RED/USE metrics, structured logs, tracing, graceful degradation, RPO/RTO.

## Low-Level Design (LLD) & SOLID Principles
- **SOLID**: Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion.
- **Core Patterns**: Strategy, Factory, Observer, Builder, Adapter, Decorator, Singleton (sparingly), Repository, State.
- Practice classics: Parking Lot, Elevator, Rate Limiter, URL Shortener, Splitwise, BookMyShow, Notification Service, Chat System.

## Backend, Cloud, DevOps & Security Checklist
- **Web Security (OWASP)**: parameterized queries (SQLi), output encoding/CSP (XSS), CSRF/SameSite cookies, server-side RBAC & ownership checks (IDOR/BOLA), password hashing (bcrypt/Argon2), rate limiting, strict SSRF allowlists, never log secrets/tokens/PII.
- **Testing Pyramid**: fast unit tests (majority) -> API/integration tests with isolated DB -> targeted E2E critical-flow tests.

## AI, Machine Learning & GenAI Engineering Essentials
- **Core ML**: bias-variance tradeoff, regularization (L1/L2), cross-validation, class imbalance (precision/recall/F1/ROC-AUC/PR-AUC), feature engineering, data leakage prevention.
- **Deep Learning**: backpropagation, vanishing/exploding gradients, BatchNorm/LayerNorm, dropout, optimizers (SGD/AdamW), CNNs, RNNs/LSTMs, Transformers (self-attention, positional encoding, multi-head attention).
- **LLM & RAG Systems**: chunking with overlap + provenance, hybrid retrieval (dense embeddings + BM25/FTS) + reranking, grounding & citations, prompt-injection defense, evaluation (faithfulness, recall@k, latency, cost), structured outputs & validated tool calling.
