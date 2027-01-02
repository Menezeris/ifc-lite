---
"@ifc-lite/renderer": patch
---

Repeated elements (instanced geometry, for example the mullions of a facade) turn translucent with the rest of the model in the ghost view. Their translucent pass wrote its uniforms into the buffer that the opaque pass of the same frame reads, so the last write won for both and the elements stayed solid.
