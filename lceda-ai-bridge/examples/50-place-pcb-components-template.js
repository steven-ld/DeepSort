const placements = [
  { primitiveId: 'PCB_COMPONENT_PRIMITIVE_ID', x: 1000, y: 1000, rotation: 0 }
];

const moved = [];
for (const item of placements) {
  const result = await eda.pcb_PrimitiveComponent.modify(item.primitiveId, {
    x: item.x,
    y: item.y,
    rotation: item.rotation
  });
  moved.push({ primitiveId: item.primitiveId, ok: Boolean(result) });
}

await eda.pcb_Document.startCalculatingRatline();
await eda.pcb_Document.save();

return { ok: true, moved };
