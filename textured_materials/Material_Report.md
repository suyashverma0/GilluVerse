# Material report (SRMU_Campus_Textured.blend, built from Stage 3)
- Audited every visible building collection, plain block, the gate and the kiosk: see Material_Audit.csv (before/after face counts).
- After: 0 faces without a material, textured base colour or UV; 0 collapsed UVs; no missing images; largest texture 512 px.
- Plain materials (glass, frames, metal, signs, solar panels, roof sheet, paints) were upgraded in place with colour, roughness and normal maps.
- Plain blocks: white plaster walls and concrete roofs. Their real colours are UNVERIFIED and they still have no windows or doors.
- Geometry and object positions verified unchanged.
- Sign lettering (text objects) stays plain colour. Unreal Engine import is untested; merge materials/atlas textures may be needed for performance.
