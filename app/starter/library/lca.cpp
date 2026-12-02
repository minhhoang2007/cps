// Lowest common ancestor with binary lifting. O(n log n) to build, O(log n) per query.
// Also gives the distance between two nodes of a tree.
//
//   LCA t(g, root);
//   t.lca(u, v);
//   t.dist(u, v);         // number of edges on the path
//
// Sample: a tree with n nodes and n - 1 edges, rooted at 1, then q queries "u v": print lca and distance.
#include <bits/stdc++.h>
using namespace std;

struct LCA {
    int LOG;
    vector<int> depth;
    vector<vector<int>> up;
    LCA(const vector<vector<int>>& g, int root) {
        int n = g.size();
        LOG = 1;
        while ((1 << LOG) < n) LOG++;
        depth.assign(n, 0);
        up.assign(LOG, vector<int>(n, root));
        // iterative DFS, so a long path doesn't overflow the stack
        vector<int> st = {root}, seen(n);
        seen[root] = 1;
        while (!st.empty()) {
            int u = st.back();
            st.pop_back();
            for (int v : g[u]) if (!seen[v]) {
                seen[v] = 1;
                depth[v] = depth[u] + 1;
                up[0][v] = u;
                st.push_back(v);
            }
        }
        for (int k = 1; k < LOG; k++)
            for (int v = 0; v < n; v++) up[k][v] = up[k - 1][up[k - 1][v]];
    }
    int lca(int a, int b) {
        if (depth[a] < depth[b]) swap(a, b);
        for (int k = LOG - 1; k >= 0; k--)
            if (depth[a] - (1 << k) >= depth[b]) a = up[k][a];
        if (a == b) return a;
        for (int k = LOG - 1; k >= 0; k--)
            if (up[k][a] != up[k][b]) a = up[k][a], b = up[k][b];
        return up[0][a];
    }
    int dist(int a, int b) { return depth[a] + depth[b] - 2 * depth[lca(a, b)]; }
};

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    cin >> n;
    vector<vector<int>> g(n + 1);
    for (int i = 0; i < n - 1; i++) {
        int u, v;
        cin >> u >> v;
        g[u].push_back(v);
        g[v].push_back(u);
    }
    LCA t(g, 1);
    int q;
    cin >> q;
    while (q--) {
        int u, v;
        cin >> u >> v;
        cout << t.lca(u, v) << ' ' << t.dist(u, v) << '\n';
    }
}
