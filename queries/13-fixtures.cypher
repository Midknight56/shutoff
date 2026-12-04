// Every fixture with its room, for the drawing.
MATCH (f:Fixture)-[:IN]->(r:Room)
RETURN f.name AS name, f.kind AS kind, f.critical AS critical, r.name AS room, r.floor AS floor,
  coalesce(f.needs, []) AS needs, coalesce(f.heater, false) AS heater
ORDER BY name
