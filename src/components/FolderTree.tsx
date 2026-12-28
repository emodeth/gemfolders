import React from "react";
import { useSearchTracking } from "~lib/useSearchTracking";
import { Tree, type NodeApi, type TreeApi } from "react-arborist";
import toast from "react-hot-toast";
import Node from "./Node";
import EmptyFolders from "./EmptyFolders";
import { useFolder } from "../context/FolderContext";
import type { Folder } from "~lib/storage";
import { truncateText } from "~lib/utils";
import { useI18n } from "~lib/i18n";
import { BULK_ACTIONS_ENABLED } from "~lib/featureFlags";
import { getOpenFolders, rememberOpenFolders, type TreeId } from "~lib/panelState";
import BulkActionBar, { BulkSelectionContext } from "./BulkActionBar";

// Matches the row pitch of Gemini's own sidebar items.
const ROW_HEIGHT = 32;

interface FolderTreeProps {
  searchTerm?: string;
  folders?: Folder[];
  dragWidth?: number;
  /** Which tree this is, so each one remembers its own open folders. */
  treeId: TreeId;
}

const FolderTree = ({ searchTerm, folders: propFolders, dragWidth = 260, treeId }: FolderTreeProps) => {
  const { folders: contextFolders, onCreate, onMove } = useFolder();
  const { t } = useI18n();
  const folders = propFolders ?? contextFolders;
  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(() => new Set(getOpenFolders(treeId)));
  const isSearching = !!searchTerm;

  React.useEffect(() => {
    rememberOpenFolders(treeId, [...expandedIds]);
  }, [treeId, expandedIds]);
  const treeRef = React.useRef<TreeApi<Folder> | null>(null);
  const [bulkActive, setBulkActive] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);

  const clearSelection = React.useCallback(() => {
    treeRef.current?.deselectAll();
    setSelectedIds([]);
    setBulkActive(false);
  }, []);

  const bulkSelection = React.useMemo(
    () => ({
      active: bulkActive,
      enter: (reset = true) => {
        // Start a fresh multi-selection rather than extending the invisible
        // single selection left by earlier plain clicks.
        if (!bulkActive && reset) treeRef.current?.deselectAll();
        setBulkActive(true);
      },
      exit: () => setBulkActive(false),
    }),
    [bulkActive]
  );

  // Search uses its own tree (see the key below), so a selection can't carry over.
  React.useEffect(() => clearSelection(), [isSearching, clearSelection]);

  React.useEffect(() => {
    if (!bulkActive) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") clearSelection();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [bulkActive, clearSelection]);

  const handleSelect = (nodes: NodeApi<Folder>[]) => {
    setSelectedIds(nodes.map((node) => node.id));
    if (nodes.length === 0) setBulkActive(false);
  };

  const handleCreate = async ({ parentId, index, type }: { parentId: string | null, index: number, type: "internal" | "leaf" }) => {
    const result = await onCreate({
      parentId,
      index,
      type: type === "internal" ? "folder" : "chat"
    });

    if (parentId) {
      setExpandedIds(prev => {
        const next = new Set(prev);
        next.add(parentId);
        return next;
      });
    }
    return result ?? null;
  };

  const findFolderName = (folderId: string | null, nodes: Folder[]): string | null => {
    if (!folderId) return "root";
    for (const node of nodes) {
      if (node.id === folderId) return node.name;
      if (node.children) {
        const found = findFolderName(folderId, node.children);
        if (found && found !== "root") return found;
      }
    }
    return null;
  };

  const handleMove = async ({ dragIds, parentId, index }: { dragIds: string[], parentId: string | null, index: number }) => {
    const isReorder = dragIds.every(id => {
      const currentParent = findNodeParent(folders, id);
      return currentParent === parentId;
    });

    await onMove({ dragIds, parentId, index });

    if (isReorder) return;

    const targetName = findFolderName(parentId, folders);

    if (parentId === null) {
      toast.success(t("movedToTopLevel"));
    } else if (targetName) {
      toast.success(t("movedTo", { name: truncateText(targetName) }));
    }
  };

  const findNodeParent = (nodes: Folder[], targetId: string, currentParentId: string | null = null): string | null | undefined => {
    for (const node of nodes) {
      if (node.id === targetId) return currentParentId;
      if (node.children) {
        const found = findNodeParent(node.children, targetId, node.id);
        if (found !== undefined) return found;
      }
    }
    return undefined;
  };

  const countVisibleNodes = (nodes: Folder[], expanded: Set<string>) => {
    let count = 0;
    const traverse = (items: Folder[]) => {
      for (const item of items) {
        count++;
        if (item.children && item.children.length > 0 && expanded.has(item.id)) {
          traverse(item.children);
        }
      }
    };
    traverse(nodes);
    return count;
  };

  const filteredFolders = React.useMemo(() => {
    if (!folders) return [];
    if (!searchTerm) return folders;

    const searchLower = searchTerm.toLowerCase();

    const filterNodes = (nodes: Folder[]): Folder[] => {
      const result: Folder[] = [];
      for (const node of nodes) {
        const matches = node.name.toLowerCase().includes(searchLower);

        if (node.type === 'chat') {
          if (matches) {
            result.push(node);
          }
        } else if (matches) {
          result.push(node);
        } else if (node.children) {
          const children = filterNodes(node.children);
          if (children.length > 0) {
            result.push({ ...node, children });
          }
        }
      }
      return result;
    };
    return filterNodes(folders);
  }, [folders, searchTerm]);

  useSearchTracking(
    searchTerm,
    React.useMemo(() => {
      const count = (nodes: Folder[]): number =>
        nodes.reduce((n, node) => n + 1 + count(node.children || []), 0);
      return searchTerm && filteredFolders ? count(filteredFolders) : 0;
    }, [filteredFolders, searchTerm])
  );

  const searchExpandedIds = React.useMemo(() => {
    if (!searchTerm || !filteredFolders) return new Set<string>();

    const ids = new Set<string>();
    const collectFolderIds = (nodes: Folder[]) => {
      for (const node of nodes) {
        if (node.type === 'folder' && node.children && node.children.length > 0) {
          ids.add(node.id);
          collectFolderIds(node.children);
        }
      }
    };
    collectFolderIds(filteredFolders);
    return ids;
  }, [searchTerm, filteredFolders]);

  const effectiveExpandedIds = searchTerm ? searchExpandedIds : expandedIds;

  const treeHeight = React.useMemo(() => {
    if (!filteredFolders) return 0;
    const visibleCount = countVisibleNodes(filteredFolders, effectiveExpandedIds);
    return Math.max(visibleCount * ROW_HEIGHT, ROW_HEIGHT);
  }, [filteredFolders, effectiveExpandedIds]);

  const handleToggle = (id: string) => {
    if (isSearching) return;
    const isOpen = !!treeRef.current?.isOpen(id);
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (isOpen) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  };

  if (!folders) return null;

  if (searchTerm && filteredFolders.length === 0) {
    return <EmptyFolders message={t("noResults")} description={t("tryDifferentSearch")} />;
  }

  if (folders.length === 0) {
    return <EmptyFolders showCreateAction />;
  }

  const showBulkBar = BULK_ACTIONS_ENABLED && bulkActive && selectedIds.length > 0;

  return (
    <BulkSelectionContext.Provider value={bulkSelection}>
    <div style={{ position: 'relative' }} className="organizer-h-full" id="gemfolders-folder-tree">
      <Tree
        // A separate tree while searching: every match shows, even inside folders
        // the user collapsed, and the open folders come back afterwards.
        key={isSearching ? "search" : "browse"}
        ref={treeRef}
        onSelect={handleSelect}
        disableMultiSelection={!BULK_ACTIONS_ENABLED}
        className="gemfolders-tree organizer-overflow-x-hidden"
        width={"100%"}
        height={treeHeight}
        rowHeight={ROW_HEIGHT}
        data={filteredFolders}
        onCreate={handleCreate}
        onMove={handleMove}
        openByDefault={isSearching}
        initialOpenState={
          isSearching ? {} : Object.fromEntries([...expandedIds].map((id) => [id, true]))
        }
        disableDrag={!!searchTerm}
        disableDrop={({ parentNode }) =>
          !!searchTerm || parentNode?.data.type === 'chat'
        }
        onToggle={handleToggle}
      >
        {(props) => <Node {...props} dragWidth={dragWidth} />}
      </Tree>
      {/* Below the rows: above them it would push the list down between two
          Ctrl+clicks and the second click would hit the wrong row. */}
      {showBulkBar && <BulkActionBar selectedIds={selectedIds} onClear={clearSelection} />}
    </div>
    </BulkSelectionContext.Provider>
  )
}

export default FolderTree