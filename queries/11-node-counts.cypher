// How many things of each kind are in the house?
MATCH (n)
RETURN labels(n)[0] AS label, count(n) AS n
ORDER BY label
