// Segment tree: point assignment and range query in O(log n), for any associative operation.
// This one keeps the minimum; change `op` and `id` for sum, max, gcd, ...
//
//   SegTree st(a);
//   st.set(i, x);         // a[i] = x
//   st.query(l, r);       // op over a[l..r)
//
// Sample: n numbers, q queries "1 i x" (a[i] = x) or "2 l r" (minimum of a[l..r], 1-based, inclusive).
#include <bits/stdc++.h>
using namespace std;

struct SegTree {
    using T = long long;
    static T op(T a, T b) { return min(a, b); }
    static constexpr T id = LLONG_MAX;  // op(id, x) == x

    int n;
    vector<T> t;
    SegTree(const vector<T>& a) : n(a.size()), t(2 * a.size(), id) {
        for (int i = 0; i < n; i++) t[n + i] = a[i];
        for (int i = n - 1; i > 0; i--) t[i] = op(t[2 * i], t[2 * i + 1]);
    }
    void set(int i, T x) {
        for (t[i += n] = x; i > 1; i >>= 1) t[i >> 1] = op(t[i & ~1], t[i | 1]);
    }
    T query(int l, int r) {
        T left = id, right = id;
        for (l += n, r += n; l < r; l >>= 1, r >>= 1) {
            if (l & 1) left = op(left, t[l++]);
            if (r & 1) right = op(t[--r], right);
        }
        return op(left, right);
    }
};

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, q;
    cin >> n >> q;
    vector<long long> a(n);
    for (auto& x : a) cin >> x;
    SegTree st(a);
    while (q--) {
        int type;
        cin >> type;
        if (type == 1) {
            int i;
            long long x;
            cin >> i >> x;
            st.set(i - 1, x);
        } else {
            int l, r;
            cin >> l >> r;
            cout << st.query(l - 1, r) << '\n';
        }
    }
}
