// Add your own: a room.
// params: name, floor
MERGE (r:Room {name: $name})
SET r.floor = $floor
RETURN r.name AS name
