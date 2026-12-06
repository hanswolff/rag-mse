"use client";

import { ArrowUpIcon } from "@/components/icons";
import { pluralize } from "@/lib/pluralization";
import type { DocumentDirectoryItem } from "@/types";
import type { DirectoryFilter } from "@/lib/document-utils";

interface DocumentBreadcrumbProps {
  directories: DocumentDirectoryItem[];
  selectedDirectory: DirectoryFilter;
  rootCount: number;
  currentCount: number;
  onNavigateRoot: () => void;
  showUpButton?: boolean;
}

export function DocumentBreadcrumb({
  directories,
  selectedDirectory,
  rootCount,
  currentCount,
  onNavigateRoot,
  showUpButton = false,
}: DocumentBreadcrumbProps) {
  const currentDirectory = selectedDirectory === "root"
    ? null
    : directories.find((directory) => directory.id === selectedDirectory) || null;

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-sm border border-gray-200 rounded-md bg-gray-50 px-3 py-2">
      <button
        type="button"
        className="link-primary inline-flex min-h-11 min-w-11 items-center justify-center font-medium sm:min-h-0 sm:min-w-0"
        onClick={onNavigateRoot}
      >
        /
      </button>
      {currentDirectory && (
        <>
          <span className="text-muted">›</span>
          <span className="text-gray-700 font-medium">{currentDirectory.name}</span>
          {showUpButton && (
            <button
              type="button"
              className="btn-icon ml-1 h-11 w-11 sm:h-8 sm:w-8"
              onClick={onNavigateRoot}
              aria-label="Zum übergeordneten Verzeichnis"
              title="Zum übergeordneten Verzeichnis"
            >
              <ArrowUpIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </>
      )}
      <span className="ml-auto text-gray-500">
        {selectedDirectory === "root"
          ? `${directories.length} ${pluralize(directories.length, "Verzeichnis", "Verzeichnisse")}, ${rootCount} ${pluralize(rootCount, "Datei", "Dateien")}`
          : `${currentCount} ${pluralize(currentCount, "Datei", "Dateien")}`}
      </span>
    </div>
  );
}
