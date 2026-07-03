const sesPath = '/absolute/path/to/routed.ses';
const sesFile = await eda.sys_FileSystem.readFileFromFileSystem(sesPath);

if (!sesFile) {
  return { ok: false, error: `Could not read SES file: ${sesPath}` };
}

const imported = await eda.pcb_Document.importAutoRouteSesFile(sesFile);
return { ok: imported };
