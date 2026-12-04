---
type: Fixture
critical: false
heater: false
kind: lights
name: workshop-lights
needs:
  - power
IN:
  - "[[Room/workshop]]"
POWER_FROM:
  - "[[Breaker/basement-circuit]]"
---
