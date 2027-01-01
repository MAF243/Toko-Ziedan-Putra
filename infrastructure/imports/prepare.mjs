import { lstat, chown, chmod } from 'node:fs/promises';

// The Compose initializer mounts only its dedicated private upload volume here.
// No recursive ownership change and no business database mount or network access.
const root = '/var/lib/optibiz-imports';
const stat = await lstat(root);
if (!stat.isDirectory() || stat.isSymbolicLink())
  throw new Error('Private import storage mount is invalid');
await chown(root, 65532, 65532);
await chmod(root, 0o700);
