---
type: Fixture
critical: false
heater: false
kind: lights
name: main-bath-lights
needs:
  - power
IN:
  - "[[Room/main-bath]]"
POWER_FROM:
  - "[[Breaker/main-bath-circuit]]"
---
