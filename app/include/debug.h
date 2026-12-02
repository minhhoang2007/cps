// Local-only debug printing. Included when LOCAL is defined (CPS builds with -DLOCAL).
//   dbg(n, a, mp);   ->  [L12] n = 5 | a = {1, 2, 3} | mp = {(1, 2), (3, 4)}
//   dbga(a, l, r);   ->  a[l..r)
// Everything goes to stderr, so it never mixes with the answer on stdout.
#pragma once
#include "cps_debug_impl.h"

#define dbg(...) cps_debug::print(__LINE__, #__VA_ARGS__, __VA_ARGS__)
#define dbga(a, l, r) do { std::cerr << "[L" << __LINE__ << "] " #a "[" << (l) << ".." << (r) << ") = {"; \
    for (int _i = (l); _i < (r); ++_i) { if (_i != (l)) std::cerr << ", "; cps_debug::out((a)[_i]); } \
    std::cerr << "}" << std::endl; } while (0)
