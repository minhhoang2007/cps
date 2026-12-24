// Arithmetic modulo a prime, with factorials for n choose k. O(N) setup, O(1) per C(n, k).
//
//   power(a, e)           // a^e mod MOD
//   C(n, k)               // n choose k mod MOD, 0 when k < 0 or k > n
//
// Change MOD to 998244353 if the problem asks for it.
// Sample: q queries "n k", print C(n, k) mod 1e9+7.
#include <bits/stdc++.h>
using namespace std;
using ll = long long;

const ll MOD = 1'000'000'007;
const int N = 1'000'000;

ll power(ll a, ll e) {
    ll r = 1;
    a %= MOD;
    if (a < 0) a += MOD;
    for (; e > 0; e >>= 1, a = a * a % MOD)
        if (e & 1) r = r * a % MOD;
    return r;
}

ll fact[N + 1], inv_fact[N + 1];

void init() {
    fact[0] = 1;
    for (int i = 1; i <= N; i++) fact[i] = fact[i - 1] * i % MOD;
    inv_fact[N] = power(fact[N], MOD - 2);  // Fermat: a^(p-2) is the inverse of a
    for (int i = N; i > 0; i--) inv_fact[i - 1] = inv_fact[i] * i % MOD;
}

ll C(int n, int k) {
    if (k < 0 || k > n) return 0;
    return fact[n] * inv_fact[k] % MOD * inv_fact[n - k] % MOD;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    init();
    int q;
    cin >> q;
    while (q--) {
        int n, k;
        cin >> n >> k;
        cout << C(n, k) << '\n';
    }
}
