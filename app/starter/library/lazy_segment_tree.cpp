// Lazy segment tree: add a value to a whole range, and ask for the sum of a range, both O(log n).
//
//   LazySeg st(a);
//   st.add(l, r, x);      // a[l..r) += x
//   st.sum(l, r);         // a[l] + ... + a[r - 1]
//
// Sample: n numbers, q queries "1 l r x" (add x to a[l..r]) or "2 l r" (sum of a[l..r]), 1-based, inclusive.
#include <bits/stdc++.h>
using namespace std;

struct LazySeg {
    int n;
    vector<long long> sm, lz;
    LazySeg(const vector<long long>& a) : n(a.size()), sm(4 * a.size()), lz(4 * a.size()) { build(1, 0, n, a); }

    void build(int v, int l, int r, const vector<long long>& a) {
        if (r - l == 1) { sm[v] = a[l]; return; }
        int m = (l + r) / 2;
        build(2 * v, l, m, a);
        build(2 * v + 1, m, r, a);
        sm[v] = sm[2 * v] + sm[2 * v + 1];
    }
    void apply(int v, int l, int r, long long x) {
        sm[v] += x * (r - l);
        lz[v] += x;
    }
    void push(int v, int l, int r) {
        if (!lz[v]) return;
        int m = (l + r) / 2;
        apply(2 * v, l, m, lz[v]);
        apply(2 * v + 1, m, r, lz[v]);
        lz[v] = 0;
    }
    void add(int ql, int qr, long long x, int v, int l, int r) {
        if (qr <= l || r <= ql) return;
        if (ql <= l && r <= qr) { apply(v, l, r, x); return; }
        push(v, l, r);
        int m = (l + r) / 2;
        add(ql, qr, x, 2 * v, l, m);
        add(ql, qr, x, 2 * v + 1, m, r);
        sm[v] = sm[2 * v] + sm[2 * v + 1];
    }
    long long sum(int ql, int qr, int v, int l, int r) {
        if (qr <= l || r <= ql) return 0;
        if (ql <= l && r <= qr) return sm[v];
        push(v, l, r);
        int m = (l + r) / 2;
        return sum(ql, qr, 2 * v, l, m) + sum(ql, qr, 2 * v + 1, m, r);
    }
    void add(int l, int r, long long x) { add(l, r, x, 1, 0, n); }
    long long sum(int l, int r) { return sum(l, r, 1, 0, n); }
};

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, q;
    cin >> n >> q;
    vector<long long> a(n);
    for (auto& x : a) cin >> x;
    LazySeg st(a);
    while (q--) {
        int type, l, r;
        cin >> type >> l >> r;
        if (type == 1) {
            long long x;
            cin >> x;
            st.add(l - 1, r, x);
        } else {
            cout << st.sum(l - 1, r) << '\n';
        }
    }
}
