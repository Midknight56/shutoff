// Remove a fixture.
// params: name
MATCH (f:Fixture {name: $name})
DETACH DELETE f
RETURN $name AS name
