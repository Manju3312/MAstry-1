# MAstry AI Complete DSA Mastery & Coding Interview Playbook

## Big-O Time & Space Complexity Guide
Choose algorithms directly from input constraint `n` (assuming ~10^8 simple operations/sec):
- `n <= 10`: `O(n!)` permutations / brute-force backtracking
- `n <= 20`: `O(2^n * n)` bitmask DP, subset enumeration
- `n <= 400`: `O(n^3)` Floyd-Warshall, interval DP
- `n <= 5,000`: `O(n^2)` nested loops, 2D DP, simple graph pairs
- `n <= 200,000`: `O(n log n)` sorting, heap, segment tree, Fenwick tree, binary search on answer, merge sort
- `n <= 1,000,000`: `O(n)` hash map, two pointers, sliding window, prefix sum, monotonic stack, BFS/DFS
- `n > 10^7`: `O(log n)` binary search / fast exponentiation or `O(1)` math formula

Key space rules: recursion stack takes `O(depth)` space (`O(n)` worst case for skewed trees/DFS, `O(log n)` for balanced recursion). Always state auxiliary space separately from output space.

## 22 Essential DSA Problem-Solving Patterns

### 1. Arrays & Hashing
Trigger: frequency counting, duplicates, anagrams, pair sums, grouping, O(1) lookup.
Core technique: hash map / hash set, bucket sort for bounded frequency (`0..n`), coordinate compression.
Classic problems: Two Sum, Group Anagrams, Top K Frequent Elements, Longest Consecutive Sequence (start only when `x - 1 not in set` for `O(n)`).

### 2. Two Pointers (Opposite & Same Direction)
Trigger: sorted array/string, pair/triplet sum, palindrome, in-place partitioning, container/water.
Core technique: move left/right pointer monotonically using an invariant that never skips valid answers.
Classic problems: Valid Palindrome, 3Sum (sort + skip duplicates), Container With Most Water, Trapping Rain Water (track `left_max`, `right_max`), Sort Colors (Dutch National Flag).

### 3. Sliding Window (Fixed & Variable)
Trigger: contiguous subarray/substring with length `k`, max/min sum, at most `k` distinct, minimum covering window.
Core technique: expand `right`, maintain invariant (`freq` map / `need` counter), shrink `left` while invalid (or while valid for shortest window).
Formula for exact-`k` subarrays: `atMost(k) - atMost(k - 1)`.
Classic problems: Longest Substring Without Repeating Characters, Minimum Window Substring, Permutation in String, Sliding Window Maximum (monotonic deque).

### 4. Prefix Sum & Difference Array
Trigger: repeated range sum queries, subarray sum equals `k`, balance/equilibrium, range updates.
Core technique: `prefix[i+1] = prefix[i] + a[i]`; range `[l, r]` is `prefix[r+1] - prefix[l]`. For count of subarrays summing to `k` (including negative numbers), store frequency of seen prefix sums with `{0: 1}`. Use difference array `diff[l] += v; diff[r+1] -= v` for batch range updates.
Classic problems: Subarray Sum Equals K, Contiguous Array, Product of Array Except Self, Range Sum Query 2D.

### 5. Binary Search & Binary Search on Answer
Trigger: sorted space, rotated sorted array, monotonic boolean predicate `feasible(mid)` (`FFFF...TTTT`).
Template (lower bound, first `True`):
```python
lo, hi = min_ans, max_ans
while lo < hi:
    mid = lo + (hi - lo) // 2
    if feasible(mid):
        hi = mid
    else:
        lo = mid + 1
return lo
```
Pitfalls: integer overflow (in C++/Java use `lo + (hi - lo) / 2`), off-by-one infinite loop when using `lo = mid` (use upper mid `lo + (hi - lo + 1) // 2`).
Classic problems: Search in Rotated Sorted Array, Koko Eating Bananas, Capacity to Ship Packages, Aggressive Cows / Magnetic Force, Split Array Largest Sum, Median of Two Sorted Arrays.

### 6. Linked Lists & Fast/Slow Pointers
Trigger: cycle detection, middle node, reversing, merging, LRU cache, k-group reversal.
Core technique: dummy head node to avoid head edge cases, `slow = slow.next; fast = fast.next.next` (Floyd's algorithm). To find cycle entry: reset one pointer to head and advance both by 1.
Classic problems: Reverse Linked List, Reverse Nodes in k-Group, Merge K Sorted Lists, Linked List Cycle II, Copy List with Random Pointer, LRU Cache (Hash Map + Doubly Linked List for `O(1)` get/put).

### 7. Stack & Monotonic Stack
Trigger: matching parentheses, nested expressions, next greater/smaller element, histogram area, span.
Core technique: maintain strictly increasing or decreasing stack of indices; when an element breaks monotonicity, pop and resolve its answer immediately. Each index is pushed/popped once (`O(n)`).
Classic problems: Valid Parentheses, Daily Temperatures, Largest Rectangle in Histogram, Maximal Rectangle, Min Stack, Evaluate Reverse Polish Notation, Asteroid Collision.

### 8. Queue, Deque & Monotonic Deque
Trigger: FIFO simulation, BFS level-order, sliding window min/max, shortest path with 0/1 weights (0-1 BFS).
Classic problems: Sliding Window Maximum, Shortest Subarray with Sum at Least K, Rotten Oranges, Design Circular Queue.

### 9. Trees, Binary Search Trees & LCA
Trigger: hierarchical data, path sums, diameter, views, serialization, BST ordering.
Core traversals: Preorder (`N-L-R`), Inorder (`L-N-R`, sorted for BST), Postorder (`L-R-N`, bottom-up DP), Level-order (BFS).
Key formulas:
- Tree height: `1 + max(left_h, right_h)`
- Diameter: maximize `left_h + right_h` at each node
- BST validation: pass `(low, high)` bounds down
- Lowest Common Ancestor (binary tree): return `node` if `node in (p, q)` or both sides non-null; otherwise non-null child.
- Binary lifting for repeated LCA queries: `up[u][k] = up[up[u][k-1]][k-1]` in `O(log n)` per query.

### 10. Trie (Prefix Tree)
Trigger: prefix search, autocomplete, dictionary word search, maximum XOR pair (bitwise trie).
Complexity: `O(L)` insert/search/prefix where `L` is word length.
Classic problems: Implement Trie, Word Search II (Trie + Backtracking), Maximum XOR of Two Numbers.

### 11. Heaps / Priority Queues & Top-K
Trigger: k-th largest/smallest, streaming median, k-way merge, interval scheduling, greedy best-first.
Core patterns: Min-heap of size `k` for top-`k` largest (`O(n log k)`). Two heaps (max-heap lower half + min-heap upper half) for running median (`O(log n)` insert, `O(1)` median).
Classic problems: Kth Largest Element, Merge K Sorted Lists, Find Median from Data Stream, Task Scheduler, Reorganize String.

### 12. Backtracking & Recursion
Trigger: generate all subsets, permutations, combinations, valid placements, constraint solving.
Template: Choose -> Explore -> Unchoose (restore state). Always prune early using validity checks and sort + skip duplicates when input contains duplicates.
Classic problems: Subsets II, Permutations, Combination Sum, N-Queens, Sudoku Solver, Word Search, Palindrome Partitioning.

### 13. Graph Traversals (BFS / DFS)
Representations: adjacency list `O(V + E)` (preferred for sparse graphs), matrix `O(V^2)` (dense graphs).
- BFS: shortest path in unweighted graphs, multi-source spread, bipartite check (2-coloring).
- DFS: connected components, cycle detection (undirected: check `neighbor != parent`; directed: 3-color states `0=unvisited, 1=visiting, 2=done`), Tarjan's bridges & articulation points.
Classic problems: Number of Islands, Clone Graph, Course Schedule I/II, Word Ladder, Pacific Atlantic Water Flow.

### 14. Shortest Path Algorithms
- Unweighted: BFS `O(V + E)`
- 0/1 edge weights: 0-1 BFS with deque `O(V + E)`
- Non-negative weights: Dijkstra with min-heap `O((V + E) log V)` (skip stale `(d, u)` if `d > dist[u]`)
- Negative weights / negative cycle detection: Bellman-Ford `O(V * E)` (relax edges `V-1` times; `V`-th relaxation detects cycle)
- All-pairs shortest path (`V <= 400`): Floyd-Warshall `O(V^3)`

### 15. Topological Sort, DSU (Union-Find) & MST
- Kahn's Algorithm (BFS topo sort): push nodes with `indegree == 0`; if processed count `< V`, a cycle exists.
- Disjoint Set Union (DSU): path compression + union by rank/size gives `O(alpha(n))` amortized per op. Ideal for dynamic connectivity, cycle detection in undirected graphs, account merging.
- Minimum Spanning Tree (MST): Kruskal (sort edges + DSU, `O(E log E)`) or Prim (min-heap, `O(E log V)`).

### 16. Intervals & Sweep Line
Trigger: overlapping meetings, merging ranges, minimum rooms/platforms.
Core technique: sort by start time for merging (`if start <= prev_end: extend`); sort by end time for max non-overlapping intervals (greedy). For max concurrent count, use event sweep `(+1 at start, -1 at end)` sorting `-1` before `+1` on ties if half-open `[s, e)`.

### 17. Greedy Algorithms
Always verify the greedy-choice property & optimal substructure with an exchange argument or counterexample check (remember Coin Change fails greedy for arbitrary denominations like `{1, 3, 4}` summing to `6`).
Classic problems: Jump Game I/II, Gas Station, Activity Selection, Fractional Knapsack, Huffman Coding, Candy.

### 18. Dynamic Programming (Complete Family)
Step-by-step DP framework: (1) Define exact state `dp[...]`, (2) Write base case, (3) Derive recurrence/transition, (4) Determine evaluation order, (5) Optimize space if only previous row/states are needed.
Key families:
- 1D Linear DP: Climbing Stairs, House Robber I/II, Decode Ways, Word Break.
- Knapsack DP: 0/1 Knapsack (iterate capacity backwards in 1D), Unbounded Knapsack / Coin Change (iterate forwards), Subset Sum, Partition Equal Subset Sum.
- String/2D DP: LCS, Edit Distance, Longest Palindromic Subsequence, Distinct Subsequences, Wildcard/Regex Matching.
- Grid DP: Unique Paths, Minimum Path Sum, Maximal Square, Dungeon Game.
- LIS: `O(n^2)` DP or `O(n log n)` patience sorting (`bisect_left` for strictly increasing).
- Stock State Machine: states `(day, holding, transactions_left)`.
- Interval DP: Matrix Chain Multiplication, Burst Balloons, Palindrome Partitioning II.
- Tree DP & Rerooting: House Robber III, Sum of Distances in Tree.
- Bitmask DP (`n <= 20`): Traveling Salesman, Partition to K Equal Sum Subsets.
- Digit DP: count numbers in `[L, R]` satisfying digit properties using `(pos, tight, leading_zero, state)`.

### 19. Bit Manipulation
Core tricks: `x & (x - 1)` clears lowest set bit; `x & -x` isolates lowest set bit; `a ^ a = 0` finds unique element; `1 << k` tests/sets bit `k`; Kernighan popcount loop.
Classic problems: Single Number I/II/III, Counting Bits, Reverse Bits, Subsets via Bitmask.

### 20. Math & Number Theory
- GCD / LCM: Euclidean algorithm `gcd(a, b) = gcd(b, a % b)`, `lcm = a // gcd(a, b) * b`.
- Sieve of Eratosthenes: all primes up to `n` in `O(n log log n)`.
- Binary Exponentiation: `a^b mod m` in `O(log b)`; modular inverse via Fermat's Little Theorem `a^(m-2) mod m` (prime `m`).
- Fast combinatorics: precompute factorials & inverse factorials mod `10^9 + 7`.

### 21. Range Query Data Structures (Segment Tree & Fenwick Tree)
- Fenwick Tree (BIT): point update + prefix sum in `O(log n)`, compact code (`i += i & -i` / `i -= i & -i`).
- Segment Tree: arbitrary associative range queries (sum, min, max, GCD) + lazy propagation for range updates in `O(log n)`.

### 22. String Matching Algorithms
- KMP (LPS array): exact pattern match in `O(n + m)`.
- Rabin-Karp: rolling hash with double mod to reduce collisions, great for substring search/dedupe.
- Z-algorithm / Manacher's: linear `O(n)` prefix match and longest palindromic substring.

## Standard DSA Answer Template (Use for Every Coding Question)
1. **Understanding & Edge Cases**: empty input, size 1, duplicates, negatives, overflow, disconnected graphs.
2. **Brute-Force Approach**: simple solution and its complexity.
3. **Optimal Pattern & Intuition**: why it works and invariant maintained.
4. **Clean Bug-Free Code**: idiomatic Python/Java/C++/JS/TS as requested.
5. **Step-by-Step Dry Run**: trace a small sample input showing variable/state changes.
6. **Exact Complexity**: Time and auxiliary Space.
7. **Follow-ups & Similar Problems**: 2–3 next variations to master the pattern.

## 12-Week Beginner-to-Interview DSA Roadmap
- Weeks 1–2: Time/Space complexity, Arrays, Hashing, Two Pointers, Sliding Window, Prefix Sum.
- Weeks 3–4: Binary Search (including BS on answer), Recursion, Linked Lists, Stacks, Monotonic Stack, Queues.
- Weeks 5–6: Binary Trees, BST, LCA, Trie, Heaps, Intervals, Greedy.
- Weeks 7–8: Backtracking, Graphs BFS/DFS, Topo Sort, DSU, Dijkstra, Bellman-Ford, MST.
- Weeks 9–10: Dynamic Programming (1D, Knapsack, 2D Strings/Grid, LIS, Stocks, Interval, Tree/Bitmask).
- Weeks 11–12: Bit Manipulation, Math/Number Theory, Segment/Fenwick Tree, KMP, timed mock interviews, error-log revision.
