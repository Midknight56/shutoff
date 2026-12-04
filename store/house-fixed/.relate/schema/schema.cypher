CREATE CONSTRAINT `breaker_name` FOR (n:`Breaker`) REQUIRE (n.`name`) IS UNIQUE;
CREATE CONSTRAINT `fixture_name` FOR (n:`Fixture`) REQUIRE (n.`name`) IS UNIQUE;
CREATE CONSTRAINT `panel_name` FOR (n:`Panel`) REQUIRE (n.`name`) IS UNIQUE;
CREATE CONSTRAINT `picture_name` FOR (n:`Picture`) REQUIRE (n.`name`) IS UNIQUE;
CREATE CONSTRAINT `room_name` FOR (n:`Room`) REQUIRE (n.`name`) IS UNIQUE;
CREATE CONSTRAINT `service_name` FOR (n:`Service`) REQUIRE (n.`name`) IS UNIQUE;
CREATE CONSTRAINT `valve_name` FOR (n:`Valve`) REQUIRE (n.`name`) IS UNIQUE;
