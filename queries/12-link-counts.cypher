// How many links of each kind are in the house?
MATCH ()-[r]->()
RETURN type(r) AS type, count(r) AS n
ORDER BY type
