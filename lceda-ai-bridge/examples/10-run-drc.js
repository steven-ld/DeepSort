const result = {};

if (eda.sch_Drc) {
  result.schematic = await eda.sch_Drc.check(true, false, true);
}

if (eda.pcb_Drc) {
  result.pcb = await eda.pcb_Drc.check(true, false, true);
}

return result;
