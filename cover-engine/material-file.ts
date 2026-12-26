import { lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

export async function writeMaterialFile(directory: string, relativePath: string, data: string | Buffer, verify: boolean) {
  if (!/^(?:[a-z0-9-]+\/)?[a-z0-9-]+\.(?:css|json|svg|webp)$/.test(relativePath)) {
    throw new Error('Invalid managed material path');
  }
  const root = resolve(directory);
  if (await realpath(root) !== root) throw new Error('Managed material directory cannot use a symbolic link');
  const output = join(root,relativePath);
  const parent = dirname(output);
  if (!verify && parent !== root) {
    await mkdir(parent).catch(error => {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    });
  }
  if (await realpath(parent) !== parent) throw new Error('Managed material folder cannot use a symbolic link');
  const current = await lstat(output).catch(error => {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return undefined;
  });
  if (current && !current.isFile()) throw new Error(`Expected a regular material file: ${relativePath}`);
  const bytes = Buffer.from(data);
  if (verify) {
    if (!current || !(await readFile(output)).equals(bytes)) throw new Error(`${relativePath} differs from generated materials`);
  } else {
    // Only the known generated pathname is replaced. File content is staged before the rename.
    const staging = await mkdtemp(join(parent,'.material-'));
    try {
      const pending = join(staging,'output');
      await writeFile(pending,bytes,{flag:'wx'});
      await rename(pending,output);
    } finally { await rm(staging,{recursive:true,force:true}); }
  }
  return bytes.length;
}
