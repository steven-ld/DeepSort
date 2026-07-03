return {
  edaKeys: Object.keys(eda).sort(),
  hasSchematicApi: Boolean(eda.sch_Document && eda.sch_PrimitiveComponent),
  hasPcbApi: Boolean(eda.pcb_Document && eda.pcb_PrimitiveComponent),
  hasFileSystemApi: Boolean(eda.sys_FileSystem)
};
