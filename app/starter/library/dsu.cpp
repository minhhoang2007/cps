// Disjoint set union (union-find) with path compression and union by size.
// Nearly O(1) per operation.
//
//   DSU d(n);
//   d.unite(a, b);       // returns false if a and b were already together
//   d.same(a, b);        // are they in the same set?
//   d.size(a);           // size of a's set
//
// Sample: n nodes, q queries "1 a b" (connect) or "2 a b" (print YES if connected).
#include <bits/stdc++.h>
using namespace std;

struct DSU {
    vector<int> p, sz;
    DSU(int n) : p(n), sz(n, 1) { iota(p.begin(), p.end(), 0); }
    int find(int x) {
        while (x != p[x]) x = p[x] = p[p[x]];
        return x;
    }
    bool unite(int a, int b) {
        a = find(a), b = find(b);
        if (a == b) return false;
        if (sz[a] < sz[b]) swap(a, b);
        p[b] = a;
        sz[a] += sz[b];
        return true;
    }
    bool same(int a, int b) { return find(a) == find(b); }
    int size(int x) { return sz[find(x)]; }
};

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, q;
    cin >> n >> q;
    DSU d(n + 1);
    while (q--) {
        int type, a, b;
        cin >> type >> a >> b;
        if (type == 1) d.unite(a, b);
        else cout << (d.same(a, b) ? "YES" : "NO") << '\n';
    }
}
