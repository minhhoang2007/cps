// Sieve that stores the smallest prime factor of every number up to N. O(N log log N).
// Gives a prime test in O(1) and a full factorization in O(log x).
//
//   is_prime(x)
//   factorize(x)          // {(prime, exponent), ...}
//
// Sample: q numbers; for each, print its factorization like 360 = 2^3 * 3^2 * 5.
#include <bits/stdc++.h>
using namespace std;

const int N = 10'000'000;
int spf[N + 1];

void sieve() {
    for (int i = 2; i <= N; i++) {
        if (spf[i]) continue;
        for (int j = i; j <= N; j += i)
            if (!spf[j]) spf[j] = i;
    }
}

bool is_prime(int x) { return x >= 2 && spf[x] == x; }

vector<pair<int, int>> factorize(int x) {
    vector<pair<int, int>> f;
    while (x > 1) {
        int p = spf[x], e = 0;
        while (x % p == 0) x /= p, e++;
        f.push_back({p, e});
    }
    return f;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    sieve();
    int q;
    cin >> q;
    while (q--) {
        int x;
        cin >> x;
        cout << x << " =";
        auto f = factorize(x);
        for (size_t i = 0; i < f.size(); i++) {
            cout << (i ? " *" : "") << ' ' << f[i].first;
            if (f[i].second > 1) cout << '^' << f[i].second;
        }
        if (f.empty()) cout << ' ' << x;
        cout << (is_prime(x) ? "  (prime)" : "") << '\n';
    }
}
