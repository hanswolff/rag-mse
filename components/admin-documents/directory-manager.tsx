import type { ReactNode } from "react";
import type { DirectoryFilter } from "@/lib/document-utils";
import type { DocumentDirectoryCrudState } from "@/lib/use-document-directory-crud";

type DirectoryManagerProps = {
  canManage: boolean;
  selectedDirectory: DirectoryFilter;
  directoryCrud: DocumentDirectoryCrudState;
};

export function DirectoryManager({ canManage, selectedDirectory, directoryCrud }: DirectoryManagerProps): ReactNode {
  const {
    newDirectoryName,
    setNewDirectoryName,
    isSavingDirectory,
    renamingDirectoryId,
    renamingDirectoryName,
    setRenamingDirectoryName,
    handleCreateDirectory,
    saveRenameDirectory,
    cancelRenameDirectory,
  } = directoryCrud;

  if (!canManage) return null;

  return (
    <>
      {selectedDirectory === "root" && (
        <form onSubmit={(event) => void handleCreateDirectory(event)} className="mb-3 flex w-full flex-col gap-2 sm:flex-row md:w-auto">
          <input
            type="text"
            className="form-input w-full md:w-72"
            placeholder="Neues Verzeichnis"
            aria-label="Name des neuen Verzeichnisses"
            value={newDirectoryName}
            onChange={(event) => setNewDirectoryName(event.target.value)}
            maxLength={120}
            disabled={isSavingDirectory}
          />
          <button type="submit" className="btn-outline whitespace-nowrap" disabled={isSavingDirectory}>
            Verzeichnis erstellen
          </button>
        </form>
      )}

      {renamingDirectoryId && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void saveRenameDirectory();
          }}
          className="mb-3 border border-gray-200 rounded-md bg-white p-3 flex flex-col sm:flex-row gap-2 sm:items-center"
        >
          <label htmlFor="rename-directory-input" className="text-sm font-medium text-gray-700 whitespace-nowrap">Verzeichnis umbenennen</label>
          <input
            id="rename-directory-input"
            type="text"
            className="form-input sm:w-80"
            value={renamingDirectoryName}
            onChange={(event) => setRenamingDirectoryName(event.target.value)}
            maxLength={120}
            disabled={isSavingDirectory}
          />
          <button type="submit" className="btn-primary px-3 py-2 text-sm" disabled={isSavingDirectory}>
            Speichern
          </button>
          <button
            type="button"
            className="btn-outline px-3 py-2 text-sm"
            onClick={cancelRenameDirectory}
            disabled={isSavingDirectory}
          >
            Abbrechen
          </button>
        </form>
      )}
    </>
  );
}
