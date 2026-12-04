---
type: Fixture
critical: false
heater: false
kind: appliance
name: microwave
needs:
  - power
IN:
  - "[[Room/kitchen]]"
POWER_FROM:
  - "[[Breaker/microwave-circuit]]"
---
