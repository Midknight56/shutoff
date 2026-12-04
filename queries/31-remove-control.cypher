// Remove a valve or breaker and its picture. What it fed is left with no feed, so the Gaps list shows it.
// params: name
MATCH (c:Valve|Breaker {name: $name})
OPTIONAL MATCH (c)<-[:SHOWS]-(p:Picture)
DETACH DELETE p, c
RETURN $name AS name
