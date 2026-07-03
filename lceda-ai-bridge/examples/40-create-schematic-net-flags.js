await eda.sch_PrimitiveComponent.createNetFlag('Power', 'VCC', 0, 0);
await eda.sch_PrimitiveComponent.createNetFlag('Ground', 'GND', 0, -100);
await eda.sch_Document.save();

return {
  ok: true,
  message: 'Created VCC and GND net flags on the current schematic page.'
};
