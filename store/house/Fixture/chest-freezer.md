---
type: Fixture
critical: true
heater: false
kind: appliance
name: chest-freezer
needs:
  - power
IN:
  - "[[Room/workshop]]"
POWER_FROM:
  - "[[Breaker/freezer-circuit]]"
---
