// Implementation behind debug.h. It is precompiled together with bits/stdc++.h to keep builds fast.
#ifndef CPS_DEBUG_IMPL_H
#define CPS_DEBUG_IMPL_H
// Plain standard headers, not bits/stdc++.h: Apple clang doesn't have it, and this file is also
// compiled inside CPS's own bits/stdc++.h.
#include <algorithm>
#include <bitset>
#include <cstddef>
#include <iostream>
#include <iterator>
#include <queue>
#include <stack>
#include <string>
#include <tuple>
#include <type_traits>
#include <utility>
#include <vector>

namespace cps_debug {
using namespace std;

template <class T, class = void> struct is_iterable : false_type {};
template <class T>
struct is_iterable<T, void_t<decltype(begin(declval<T&>())), decltype(end(declval<T&>()))>> : true_type {};

template <class T> void out(const T& x);

inline void out(const string& s) { cerr << '"' << s << '"'; }
inline void out(const char* s) { cerr << '"' << s << '"'; }
inline void out(char c) { cerr << '\'' << c << '\''; }
inline void out(bool b) { cerr << (b ? "true" : "false"); }
#ifdef __SIZEOF_INT128__
inline void out(__int128 x) {
    if (x == 0) { cerr << 0; return; }
    if (x < 0) { cerr << '-'; x = -x; }
    string s;
    while (x) { s += char('0' + int(x % 10)); x /= 10; }
    reverse(s.begin(), s.end());
    cerr << s;
}
#endif
template <class A, class B> void out(const pair<A, B>& p) {
    cerr << '('; out(p.first); cerr << ", "; out(p.second); cerr << ')';
}
template <class... T> void out(const tuple<T...>& t) {
    cerr << '(';
    apply([](const auto&... xs) { size_t i = 0; ((cerr << (i++ ? ", " : ""), out(xs)), ...); }, t);
    cerr << ')';
}
template <class T, class C> void out(stack<T, C> s) {
    vector<T> v; while (!s.empty()) { v.push_back(s.top()); s.pop(); }
    cerr << "stack(top→)"; out(v);
}
template <class T, class C> void out(queue<T, C> q) {
    vector<T> v; while (!q.empty()) { v.push_back(q.front()); q.pop(); }
    cerr << "queue(front→)"; out(v);
}
template <class T, class C, class Cmp> void out(priority_queue<T, C, Cmp> q) {
    vector<T> v; while (!q.empty()) { v.push_back(q.top()); q.pop(); }
    cerr << "pq(top→)"; out(v);
}
template <size_t N> void out(const bitset<N>& b) { cerr << b.to_string(); }

template <class T> void out(const T& x) {
    if constexpr (is_iterable<T>::value) {
        cerr << '{';
        bool first = true;
        for (const auto& e : x) { if (!first) cerr << ", "; first = false; out(e); }
        cerr << '}';
    } else {
        cerr << x;
    }
}

inline vector<string> split_names(const string& s) {
    vector<string> r; string cur; int depth = 0; bool str = false;
    for (char c : s) {
        if (c == '"' ) str = !str;
        if (!str) {
            if (c == '(' || c == '{' || c == '[' || c == '<') depth++;
            if (c == ')' || c == '}' || c == ']' || c == '>') depth--;
            if (c == ',' && depth == 0) { r.push_back(cur); cur.clear(); continue; }
        }
        if (!(cur.empty() && c == ' ')) cur += c;
    }
    r.push_back(cur);
    return r;
}

template <class... T> void print(int line, const char* names, const T&... xs) {
    auto ns = split_names(names);
    cerr << "[L" << line << "] ";
    size_t i = 0;
    ((cerr << (i ? " | " : "") << ns[i] << " = ", out(xs), ++i), ...);
    cerr << endl;
}
}  // namespace cps_debug
#endif
