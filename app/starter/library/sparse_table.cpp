// Sparse table: range minimum on a fixed array. O(n log n) to build, O(1) per query.
// Works for any idempotent operation (min, max, gcd), not for sum.
//
//   SparseTable sp(a);
//   sp.query(l, r);       // min of a[l..r)
//
// Sample: n numbers, q queries "l r" (minimum of a[l..r], 1-based, inclusive).
#include <bits/stdc++.h>
using namespace std;

struct SparseTable {
    vector<vector<int>> t;
    SparseTable(const vector<int>& a) : t(1, a) {
        int n = a.size();
        for (int k = 1; (1 << k) <= n; k++) {
            t.emplace_back(n - (1 << k) + 1);
            for (int i = 0; i + (1 << k) <= n; i++)
                t[k][i] = min(t[k - 1][i], t[k - 1][i + (1 << (k - 1))]);
        }
    }
    int query(int l, int r) {
        int k = __lg(r - l);
        return min(t[k][l], t[k][r - (1 << k)]);
    }
};

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, q;
    cin >> n >> q;
    vector<int> a(n);
    for (auto& x : a) cin >> x;
    SparseTable sp(a);
    while (q--) {
        int l, r;
        cin >> l >> r;
        cout << sp.query(l - 1, r) << '\n';
    }
}
