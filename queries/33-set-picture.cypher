// Attach a photo to a valve or breaker. The photo is kept in the record itself, so an export carries it.
// params: name, file
MATCH (c:Valve|Breaker {name: $name})
OPTIONAL MATCH (c)<-[:SHOWS]-(old:Picture)
DETACH DELETE old
WITH DISTINCT c
CREATE (:Picture {name: $name + '-photo', file: $file})-[:SHOWS]->(c)
RETURN c.name AS name
