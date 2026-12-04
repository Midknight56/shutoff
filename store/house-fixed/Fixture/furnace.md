---
type: Fixture
critical: true
heater: false
kind: appliance
name: furnace
needs:
  - power
  - gas
GAS_FROM:
  - "[[Valve/furnace-gas-cock]]"
IN:
  - "[[Room/utility-room]]"
POWER_FROM:
  - "[[Breaker/furnace-circuit]]"
---
