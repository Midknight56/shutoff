// Every fixture with its room, for the drawing.
MATCH (f:Fixture)-[:IN]->(r:Room)
RETURN f.name AS name, f.kind AS kind, f.critical AS critical, r.name AS room, r.floor AS floor
ORDER BY name
