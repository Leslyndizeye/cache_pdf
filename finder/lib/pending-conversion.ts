let pendingFiles: File[] = [];

export function setPendingConversionFiles(files: File[]) {
  pendingFiles = files;
}

export function takePendingConversionFiles() {
  const files = pendingFiles;
  pendingFiles = [];
  return files;
}
