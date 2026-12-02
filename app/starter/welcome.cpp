// Welcome to CPS.
//
// This is a tiny problem with two tests already filled in on the
// right. Press Ctrl+Enter (⌘↵ on a Mac) to run both.
//
// Problem: each test case gives n and an array a.
// Print the sum of a and its largest element.
//
// Things to try:
//   - dbg(...) prints names and values to the console. It only
//     exists on your machine, so you can leave it in and submit.
//   - Change a[i] to a[i + 1] in the loop below, turn on Sanitize
//     and run again: it stops at the exact line.
//   - Press F1 (⌘⇧/ on a Mac) for every shortcut and feature.
//
// The library folder has ready-made data structures (DSU, Fenwick
// tree, segment trees, ...). Each is a full program with a test.
#include <bits/stdc++.h>
using namespace std;

#ifdef LOCAL
#include "debug.h"
#else
#define dbg(...)
#define dbga(...)
#endif

using ll = long long;

void solve() {
    int n;
    cin >> n;
    vector<ll> a(n);
    for (int i = 0; i < n; i++) cin >> a[i];
    dbg(n, a);
    ll sum = 0, best = LLONG_MIN;
    for (int i = 0; i < n; i++) {
        sum += a[i];
        best = max(best, a[i]);
    }
    cout << sum << ' ' << best << '\n';
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int t = 1;
    cin >> t;
    while (t--) solve();
    return 0;
}
