---
type: Fixture
critical: true
heater: false
kind: pump
name: sump-pump
needs:
  - power
IN:
  - "[[Room/utility-room]]"
POWER_FROM:
  - "[[Breaker/sump-pump-circuit]]"
---
