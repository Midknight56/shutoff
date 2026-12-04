---
type: Fixture
critical: false
heater: false
kind: appliance
name: doorbell
needs:
  - power
IN:
  - "[[Room/entry]]"
POWER_FROM:
  - "[[Breaker/entry-lights]]"
---
