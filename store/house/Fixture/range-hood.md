---
type: Fixture
critical: false
heater: false
kind: appliance
name: range-hood
needs:
  - power
IN:
  - "[[Room/kitchen]]"
POWER_FROM:
  - "[[Breaker/range-circuit]]"
---
