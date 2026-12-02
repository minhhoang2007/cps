// Fenwick tree (binary indexed tree): point update and prefix sum in O(log n).
// Indexes are 0-based here.
//
//   Fenwick<long long> f(n);
//   f.add(i, x);          // a[i] += x
//   f.sum(r);             // a[0] + ... + a[r - 1]
//   f.sum(l, r);          // a[l] + ... + a[r - 1]
//
// Sample: n numbers, then q queries "1 i x" (a[i] += x) or "2 l r" (sum of a[l..r], 1-based, inclusive).
#include <bits/stdc++.h>
using namespace std;

template <class T>
struct Fenwick {
    int n;
    vector<T> t;
    Fenwick(int n) : n(n), t(n + 1) {}
    void add(int i, T x) {
        for (i++; i <= n; i += i & -i) t[i] += x;
    }
    T sum(int r) {
        T s{};
        for (; r > 0; r -= r & -r) s += t[r];
        return s;
    }
    T sum(int l, int r) { return sum(r) - sum(l); }
};

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, q;
    cin >> n >> q;
    Fenwick<long long> f(n);
    for (int i = 0; i < n; i++) {
        long long x;
        cin >> x;
        f.add(i, x);
    }
    while (q--) {
        int type;
        cin >> type;
        if (type == 1) {
            int i;
            long long x;
            cin >> i >> x;
            f.add(i - 1, x);
        } else {
            int l, r;
            cin >> l >> r;
            cout << f.sum(l - 1, r) << '\n';
        }
    }
}
