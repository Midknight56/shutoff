// Export: every link, by the names at its two ends.
MATCH (a)-[r]->(b)
RETURN labels(a)[0] AS a_label, a.name AS a, type(r) AS type, labels(b)[0] AS b_label, b.name AS b
ORDER BY a, type, b
