// Dijkstra: shortest paths from one source when all edge weights are non-negative. O(m log n).
//
//   vector<vector<pair<int, ll>>> g(n);   // g[u] = {(v, w), ...}
//   auto d = dijkstra(g, s);              // d[v] = distance, or INF if unreachable
//
// Sample: n nodes, m undirected edges "u v w". Print the distance from 1 to every node (-1 if unreachable).
#include <bits/stdc++.h>
using namespace std;
using ll = long long;

const ll INF = LLONG_MAX / 4;

vector<ll> dijkstra(const vector<vector<pair<int, ll>>>& g, int s) {
    vector<ll> d(g.size(), INF);
    priority_queue<pair<ll, int>, vector<pair<ll, int>>, greater<>> pq;
    d[s] = 0;
    pq.push({0, s});
    while (!pq.empty()) {
        auto [du, u] = pq.top();
        pq.pop();
        if (du != d[u]) continue;  // an older, longer entry
        for (auto [v, w] : g[u]) {
            if (d[u] + w < d[v]) {
                d[v] = d[u] + w;
                pq.push({d[v], v});
            }
        }
    }
    return d;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, m;
    cin >> n >> m;
    vector<vector<pair<int, ll>>> g(n + 1);
    for (int i = 0; i < m; i++) {
        int u, v;
        ll w;
        cin >> u >> v >> w;
        g[u].push_back({v, w});
        g[v].push_back({u, w});
    }
    auto d = dijkstra(g, 1);
    for (int v = 1; v <= n; v++) cout << (d[v] == INF ? -1 : d[v]) << " \n"[v == n];
}
