// Prefix function (KMP): pi[i] is the length of the longest proper prefix of s[0..i] that is
// also a suffix of it. Finds every occurrence of a pattern in a text in O(n + m).
//
//   auto pi = prefix_function(s);
//   auto pos = find_all(text, pattern);   // 0-based start positions
//
// Sample: a text and a pattern; print how many times the pattern occurs and where (1-based).
#include <bits/stdc++.h>
using namespace std;

vector<int> prefix_function(const string& s) {
    vector<int> pi(s.size());
    for (size_t i = 1; i < s.size(); i++) {
        int k = pi[i - 1];
        while (k > 0 && s[i] != s[k]) k = pi[k - 1];
        if (s[i] == s[k]) k++;
        pi[i] = k;
    }
    return pi;
}

vector<int> find_all(const string& text, const string& pat) {
    auto pi = prefix_function(pat + '\0' + text);
    vector<int> pos;
    int m = pat.size();
    for (size_t i = m + 1; i < pi.size(); i++)
        if (pi[i] == m) pos.push_back(i - 2 * m);
    return pos;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    string text, pat;
    cin >> text >> pat;
    auto pos = find_all(text, pat);
    cout << pos.size() << '\n';
    for (size_t i = 0; i < pos.size(); i++) cout << pos[i] + 1 << " \n"[i + 1 == pos.size()];
}
