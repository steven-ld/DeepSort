const dsnFile = await eda.pcb_ManufactureData.getDsnFile('AI_AutoRoute_DSN');

if (!dsnFile) {
  return { ok: false, error: 'No DSN file was produced. Open a PCB document first.' };
}

await eda.sys_FileSystem.saveFile(dsnFile);
return { ok: true, fileName: dsnFile.name };
