// The service record of one thing, newest first.
// params: thing
MATCH (s:Service)-[:ON]->(t {name: $thing})
RETURN s.date AS date, s.what AS what, s.who AS who
ORDER BY date DESC
