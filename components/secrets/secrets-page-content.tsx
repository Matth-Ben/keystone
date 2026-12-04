"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import {
  DndContext,
  DragOverlay,
  pointerWithin,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  DragStartEvent,
  DragEndEvent,
} from "@dnd-kit/core";
import { toast } from "sonner";
import {
  ChevronRight,
  ChevronDown,
  FolderClosed,
  FolderOpen,
  Plus,
  MoreHorizontal,
  Pencil,
  Trash2,
  GripVertical,
  Server,
  Database,
  Key,
  FileText,
  Globe,
  Folder,
  Building2,
  Search,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import {
  moveSecretToFolder,
  moveSecretToClient,
  deleteFolder,
} from "@/lib/actions/folders";
import { CreateFolderDialog } from "./create-folder-dialog";
import { SecretQuickActions } from "./secret-quick-actions";
import { TYPE_LABELS } from "./secret-list";
import { SecretDetailPanel } from "./secret-detail-panel";
import { CreateSecretDialog } from "./create-secret-dialog";
import { deleteSecret, Secret, SecretType } from "@/lib/actions/secrets";
import { unwrap } from "@/lib/action-result";
import { buildSecretTree } from "@/lib/secret-tree";

import type { Client } from "@/lib/actions/clients";
import type { SecretFolder } from "@/lib/actions/folders";
import type { OrgRole } from "@/lib/rbac";

const TYPE_ICONS: Record<SecretType, any> = {
  db: Database,
  ssh: Server,
  ftp: Folder,
  cms: Globe,
  api: Key,
  other: FileText,
};

interface SecretWithRelations extends Secret {
  clients?: { id: string; name: string } | null;
  role?: OrgRole;
}

interface SecretsPageContentProps {
  // Mode « Tous mes secrets » : rôle de l'utilisateur dans chaque organisation
  rolesByOrg?: Record<string, OrgRole>;
  secrets: SecretWithRelations[];
  folders: SecretFolder[];
  clients: Client[];
  organizationId: string | null;
  role: OrgRole;
  // « Tout » : nom de chaque organisation, pour situer les éléments
  orgNames?: Record<string, string>;
}

function FolderGroup({
  folder,
  secrets,
  isExpanded,
  onToggle,
  onEdit,
  onDelete,
  onSecretClick,
  selectedSecretId,
  canWrite,
  canDeleteFolder,
  orgName,
}: {
  folder: SecretFolder;
  secrets: SecretWithRelations[];
  isExpanded: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onSecretClick: (secret: SecretWithRelations) => void;
  selectedSecretId: string | null;
  canWrite: boolean;
  canDeleteFolder: boolean;
  orgName?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `folder-${folder.id}`,
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-lg border bg-card transition-all group",
        isOver && "ring-2 ring-primary ring-inset bg-primary/5",
      )}
    >
      <div
        className="flex items-center gap-2 p-3 cursor-pointer hover:bg-muted/50"
        onClick={onToggle}
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {isExpanded ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
          ) : (
            <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
          )}
          {isExpanded ? (
            <FolderOpen
              className="h-5 w-5 shrink-0"
              style={{ color: folder.color || undefined }}
            />
          ) : (
            <FolderClosed
              className="h-5 w-5 shrink-0"
              style={{ color: folder.color || undefined }}
            />
          )}
          <span className="font-medium truncate">{folder.name}</span>
          <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded shrink-0">
            {secrets.length}
          </span>
          {orgName && (
            <span className="text-xs text-muted-foreground truncate">{orgName}</span>
          )}
        </div>

        {canWrite && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 opacity-0 group-hover:opacity-100"
                onClick={(e) => e.stopPropagation()}
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit();
                }}
              >
                <Pencil className="mr-2 h-4 w-4" />
                Modifier
              </DropdownMenuItem>
              {canDeleteFolder && (
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete();
                  }}
                  className="text-destructive focus:text-destructive"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Supprimer
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {isExpanded && (
        <div className="border-t px-3 pb-3">
          {secrets.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              Glissez des secrets ici
            </p>
          ) : (
            <div className="space-y-1 pt-2">
              {secrets.map((secret) => (
                <DraggableSecret
                  key={secret.id}
                  secret={secret}
                  isSelected={selectedSecretId === secret.id}
                  onClick={() => onSecretClick(secret)}
                  canDrag={canWrite}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Groupe généré à partir du client des secrets
function ClientGroup({
  client,
  secrets,
  isExpanded,
  onToggle,
  onSecretClick,
  selectedSecretId,
  canWrite,
  orgName,
}: {
  client: Client;
  secrets: SecretWithRelations[];
  isExpanded: boolean;
  onToggle: () => void;
  onSecretClick: (secret: SecretWithRelations) => void;
  selectedSecretId: string | null;
  canWrite: boolean;
  orgName?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `client-${client.id}`,
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-lg border bg-card transition-all",
        isOver && "ring-2 ring-primary ring-inset bg-primary/5",
      )}
    >
      <div
        className="flex items-center gap-2 p-3 cursor-pointer hover:bg-muted/50"
        onClick={onToggle}
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {isExpanded ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
          ) : (
            <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
          )}
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-primary/10 text-xs font-semibold overflow-hidden">
            {client.logo_url ? (
              <img
                src={client.logo_url}
                alt={client.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <Building2 className="h-4 w-4 text-primary" />
            )}
          </div>
          <span className="font-medium truncate">{client.name}</span>
          <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded shrink-0">
            {secrets.length}
          </span>
          {orgName && (
            <span className="text-xs text-muted-foreground truncate">{orgName}</span>
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="border-t px-3 pb-3">
          <div className="space-y-1 pt-2">
            {secrets.map((secret) => (
              <DraggableSecret
                key={secret.id}
                secret={secret}
                isSelected={selectedSecretId === secret.id}
                onClick={() => onSecretClick(secret)}
                canDrag={canWrite}
                showClient={false}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Draggable secret item
function DraggableSecret({
  secret,
  isSelected,
  onClick,
  canDrag,
  showClient = true,
}: {
  secret: SecretWithRelations;
  isSelected: boolean;
  onClick: () => void;
  canDrag: boolean;
  showClient?: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `secret-${secret.id}`,
  });

  const Icon = TYPE_ICONS[secret.type] || FileText;

  return (
    <div
      ref={setNodeRef}
      onClick={onClick}
      className={cn(
        "flex items-center gap-2 p-2 rounded-md cursor-pointer transition-all",
        isSelected ? "bg-primary/10 border border-primary" : "hover:bg-muted",
        isDragging && "opacity-50 shadow-lg bg-card border",
      )}
    >
      {canDrag && (
        <div
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground touch-none"
          onClick={(e) => e.stopPropagation()}
        >
          <GripVertical className="h-3 w-3" />
        </div>
      )}
      <div
        className={cn(
          "rounded p-1.5",
          isSelected
            ? "bg-primary text-primary-foreground"
            : "bg-primary/10 text-primary",
        )}
      >
        <Icon className="h-3 w-3" />
      </div>
      <span className="text-sm font-medium truncate">{secret.title}</span>
      {showClient && secret.clients?.name && (
        <span className="text-xs text-muted-foreground truncate">
          — {secret.clients.name}
        </span>
      )}
      <SecretQuickActions secret={secret} canReveal={secret.role !== "restricted"} />
    </div>
  );
}

// Secret rangé nulle part ; y déposer un secret le sort de son dossier
function LooseSecret({
  secret,
  isSelected,
  onClick,
  canDrag,
  orgName,
}: {
  secret: SecretWithRelations;
  isSelected: boolean;
  onClick: () => void;
  canDrag: boolean;
  orgName?: string;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `secret-${secret.id}`,
  });
  const { setNodeRef: setDropRef } = useDroppable({ id: `secret-${secret.id}` });

  const Icon = TYPE_ICONS[secret.type] || FileText;

  return (
    <div
      ref={(node) => {
        setNodeRef(node);
        setDropRef(node);
      }}
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 p-3 rounded-lg border bg-card cursor-pointer transition-all",
        isSelected
          ? "border-primary bg-primary/5 shadow-md"
          : "hover:shadow-md hover:border-primary/20",
        isDragging && "opacity-50 shadow-lg",
      )}
    >
      {canDrag && (
        <div
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground touch-none"
          onClick={(e) => e.stopPropagation()}
        >
          <GripVertical className="h-4 w-4" />
        </div>
      )}
      <div
        className={cn(
          "rounded-lg p-2",
          isSelected
            ? "bg-primary text-primary-foreground"
            : "bg-primary/10 text-primary",
        )}
      >
        <Icon className="h-4 w-4" />
      </div>
      <span className="font-medium truncate">{secret.title}</span>
      {orgName && (
        <span className="text-xs text-muted-foreground truncate">{orgName}</span>
      )}
      <SecretQuickActions secret={secret} canReveal={secret.role !== "restricted"} />
    </div>
  );
}

export function SecretsPageContent({
  secrets: rawSecrets,
  folders,
  clients,
  organizationId,
  role,
  rolesByOrg,
  orgNames,
}: SecretsPageContentProps) {
  const canWrite = role !== "restricted";

  // Sans organisation, l'élément est personnel : tous les droits
  const roleFor = (orgId: string | null | undefined): OrgRole =>
    organizationId ? role : orgId ? (rolesByOrg?.[orgId] ?? "restricted") : "admin";

  const orgNameFor = (orgId: string | null | undefined) =>
    orgId ? orgNames?.[orgId] : undefined;

  const allSecrets = useMemo(
    () => rawSecrets.map((s) => ({ ...s, role: roleFor(s.organization_id) })),
    [rawSecrets, role, rolesByOrg, organizationId],
  );

  const [typeFilter, setTypeFilter] = useState<SecretType | null>(null);
  const presentTypes = useMemo(
    () => (Object.keys(TYPE_ICONS) as SecretType[]).filter((t) => allSecrets.some((s) => s.type === t)),
    [allSecrets],
  );
  const secrets = useMemo(
    () => (typeFilter ? allSecrets.filter((s) => s.type === typeFilter) : allSecrets),
    [allSecrets, typeFilter],
  );

  // « / » place le curseur dans la recherche
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key !== "/" || e.ctrlKey || e.metaKey) return;
      if (target.closest("input, textarea, select, [contenteditable], [role=dialog]")) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set(),
  );
  const [expandedClients, setExpandedClients] = useState<Set<string>>(
    new Set(),
  );
  // On retient l'identifiant : le détail suit les données rafraîchies
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedSecret = allSecrets.find((s) => s.id === selectedId) ?? null;
  const setSelectedSecret = (secret: SecretWithRelations | null) =>
    setSelectedId(secret?.id ?? null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [searchExpandedFolders, setSearchExpandedFolders] = useState<Set<string>>(new Set());
  const [searchExpandedClients, setSearchExpandedClients] = useState<Set<string>>(new Set());

  // Dialogs
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [folderToEdit, setFolderToEdit] = useState<SecretFolder | undefined>();
  const [folderToDelete, setFolderToDelete] = useState<
    SecretFolder | undefined
  >();
  const [createSecretOpen, setCreateSecretOpen] = useState(false);
  const [secretToEdit, setSecretToEdit] = useState<Secret | undefined>();
  const [secretToDelete, setSecretToDelete] = useState<Secret | undefined>();

  const { groups, loose } = useMemo(
    () => buildSecretTree(secrets, folders, clients),
    [secrets, folders, clients],
  );

  // Helper function to check if a secret matches search terms
  const matchesSearch = (secret: SecretWithRelations, terms: string[]): boolean => {
    if (terms.length === 0) return true;
    const searchable = [
      secret.title,
      secret.username,
      secret.host,
      secret.url,
      secret.db_name,
      secret.notes,
      secret.clients?.name,
      ...(secret.tags || []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return terms.every((term) => searchable.includes(term));
  };

  // La recherche garde les groupes qui ont au moins un résultat, et les déplie
  const searchTerms = useMemo(
    () => search.toLowerCase().split(/\s+/).filter((t) => t.length > 0),
    [search],
  );

  const visibleGroups = useMemo(() => {
    if (searchTerms.length === 0) return groups;
    return groups
      .map((g) => ({ ...g, secrets: g.secrets.filter((s) => matchesSearch(s, searchTerms)) }))
      .filter((g) => g.secrets.length > 0);
  }, [groups, searchTerms]);

  const visibleLoose = useMemo(
    () => loose.filter((s) => matchesSearch(s, searchTerms)),
    [loose, searchTerms],
  );

  useEffect(() => {
    const matching = (kind: "folder" | "client") =>
      new Set(
        searchTerms.length > 0
          ? visibleGroups.filter((g) => g.kind === kind).map((g) => g.id)
          : [],
      );
    setSearchExpandedFolders(matching("folder"));
    setSearchExpandedClients(matching("client"));
  }, [searchTerms, visibleGroups]);

  // Effective expanded state (manual + search-triggered)
  const effectiveExpandedFolders = useMemo(() => {
    const combined = new Set(expandedFolders);
    searchExpandedFolders.forEach((id) => combined.add(id));
    return combined;
  }, [expandedFolders, searchExpandedFolders]);

  const effectiveExpandedClients = useMemo(() => {
    const combined = new Set(expandedClients);
    searchExpandedClients.forEach((id) => combined.add(id));
    return combined;
  }, [expandedClients, searchExpandedClients]);

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
  );

  const toggleFolder = (folderId: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  };

  const toggleClient = (clientId: string) => {
    setExpandedClients((prev) => {
      const next = new Set(prev);
      if (next.has(clientId)) {
        next.delete(clientId);
      } else {
        next.add(clientId);
      }
      return next;
    });
  };

  const allExpanded = visibleGroups.every((g) =>
    (g.kind === "folder" ? effectiveExpandedFolders : effectiveExpandedClients).has(g.id),
  );

  const toggleAll = () => {
    const ids = (kind: "folder" | "client") =>
      new Set(allExpanded ? [] : visibleGroups.filter((g) => g.kind === kind).map((g) => g.id));
    setExpandedFolders(ids("folder"));
    setExpandedClients(ids("client"));
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (!over || active.id === over.id) return;

    const secretId = String(active.id).replace("secret-", "");
    const overIdStr = String(over.id);
    const currentSecret = secrets.find((s) => s.id === secretId);
    if (!currentSecret) return;

    // Dépôt sur un client
    if (overIdStr.startsWith("client-")) {
      const targetClientId = overIdStr.replace("client-", "");
      // Un secret rangé dans un dossier doit aussi pouvoir revenir chez son client
      if (currentSecret.client_id !== targetClientId || currentSecret.folder_id) {
        try {
          await moveSecretToClient(secretId, targetClientId).then(unwrap);
          const targetClient = clients.find((c) => c.id === targetClientId);
          toast.success(
            `Secret déplacé vers ${targetClient?.name || "le client"}`,
          );
        } catch (error: any) {
          toast.error(error.message || "Erreur lors du déplacement");
        }
      }
      return;
    }

    // Sur un dossier : y ranger. Sur un secret isolé : sortir du dossier.
    const targetFolderId = overIdStr.startsWith("folder-")
      ? overIdStr.replace("folder-", "")
      : null;

    if (currentSecret.folder_id !== targetFolderId) {
      try {
        await moveSecretToFolder(secretId, targetFolderId).then(unwrap);
        toast.success(
          targetFolderId
            ? "Secret déplacé dans le dossier"
            : "Secret retiré du dossier",
        );
      } catch (error: any) {
        toast.error(error.message || "Erreur lors du déplacement");
      }
    }
  };

  const handleDeleteFolder = async () => {
    if (!folderToDelete) return;
    try {
      await deleteFolder(folderToDelete.id).then(unwrap);
      toast.success("Dossier supprimé");
      setFolderToDelete(undefined);
    } catch (error: any) {
      toast.error(error.message || "Erreur lors de la suppression");
    }
  };

  const handleDeleteSecret = async () => {
    if (!secretToDelete) return;
    try {
      await deleteSecret(secretToDelete.id).then(unwrap);
      toast.success("Secret supprimé");
      if (selectedId === secretToDelete.id) {
        setSelectedSecret(null);
      }
      setSecretToDelete(undefined);
    } catch (error: any) {
      toast.error(error.message || "Erreur lors de la suppression");
    }
  };

  const activeSecret = activeId
    ? secrets.find((s) => `secret-${s.id}` === activeId)
    : null;

  // Check if there's any content to display (considering search filter)
  const hasContent = visibleGroups.length > 0 || visibleLoose.length > 0;

  // Check if there's any content at all (without filter)
  const hasAnySecrets = folders.length > 0 || allSecrets.length > 0;

  return (
    <div className="flex gap-6">
      {/* Main list */}
      <div
        className={cn(
          "flex-1 space-y-4 transition-all",
          "min-w-0",
          selectedSecret && "lg:max-w-[calc(100%-420px)]",
        )}
      >
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="relative w-full sm:max-w-md">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              ref={searchRef}
              placeholder="Rechercher des secrets…  ( / )"
              aria-label="Rechercher des secrets"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {canWrite && (
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  setFolderToEdit(undefined);
                  setCreateFolderOpen(true);
                }}
                variant="outline"
                size="sm"
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Nouveau dossier
              </Button>
              <Button
                onClick={() => {
                  setSecretToEdit(undefined);
                  setCreateSecretOpen(true);
                }}
                size="sm"
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Nouveau secret
              </Button>
            </div>
          )}
        </div>

        {hasAnySecrets && (
          <div className="flex flex-wrap items-center gap-2">
            {presentTypes.length > 1 &&
              [null, ...presentTypes].map((type) => (
                <Button
                  key={type ?? "all"}
                  size="sm"
                  variant={typeFilter === type ? "default" : "outline"}
                  aria-pressed={typeFilter === type}
                  onClick={() => setTypeFilter(type)}
                >
                  {type ? TYPE_LABELS[type] : "Tous"}
                  <span className="ml-1 text-xs opacity-70">
                    {type ? allSecrets.filter((s) => s.type === type).length : allSecrets.length}
                  </span>
                </Button>
              ))}
            {visibleGroups.length > 0 && (
              <Button size="sm" variant="ghost" className="ml-auto" onClick={toggleAll}>
                {allExpanded ? "Tout replier" : "Tout déplier"}
              </Button>
            )}
          </div>
        )}

        {!hasAnySecrets ? (
          <div className="flex flex-col items-center justify-center p-12 border rounded-lg border-dashed text-center">
            <div className="rounded-full bg-secondary p-4 mb-4">
              <Key className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-semibold">Aucun secret</h3>
            <p className="text-muted-foreground text-sm max-w-sm mt-2">
              Commencez par créer un secret pour stocker vos identifiants en
              toute sécurité.
            </p>
            {canWrite && (
              <Button
                className="mt-4"
                onClick={() => setCreateSecretOpen(true)}
              >
                <Plus className="h-4 w-4 mr-2" />
                Créer un secret
              </Button>
            )}
          </div>
        ) : !hasContent ? (
          <div className="flex flex-col items-center justify-center p-12 border rounded-lg border-dashed text-center">
            <div className="rounded-full bg-secondary p-4 mb-4">
              <Search className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-semibold">Aucun résultat</h3>
            <p className="text-muted-foreground text-sm max-w-sm mt-2">
              Aucun secret ne correspond à vos filtres.
            </p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => {
                setSearch("");
                setTypeFilter(null);
              }}
            >
              Effacer les filtres
            </Button>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={pointerWithin}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveId(null)}
          >
            {/* Dossiers et clients de A à Z, puis les secrets isolés */}
            <div className="space-y-2">
              {visibleGroups.map((group) =>
                group.kind === "folder" ? (
                  <FolderGroup
                    key={`folder-${group.id}`}
                    folder={group.folder}
                    secrets={group.secrets}
                    isExpanded={effectiveExpandedFolders.has(group.id)}
                    onToggle={() => toggleFolder(group.id)}
                    onEdit={() => {
                      setFolderToEdit(group.folder);
                      setCreateFolderOpen(true);
                    }}
                    onDelete={() => setFolderToDelete(group.folder)}
                    onSecretClick={setSelectedSecret}
                    selectedSecretId={selectedSecret?.id || null}
                    canWrite={roleFor(group.folder.organization_id) !== "restricted"}
                    canDeleteFolder={roleFor(group.folder.organization_id) === "admin"}
                    orgName={orgNameFor(group.folder.organization_id)}
                  />
                ) : (
                  <ClientGroup
                    key={`client-${group.id}`}
                    client={group.client}
                    secrets={group.secrets}
                    isExpanded={effectiveExpandedClients.has(group.id)}
                    onToggle={() => toggleClient(group.id)}
                    onSecretClick={setSelectedSecret}
                    selectedSecretId={selectedSecret?.id || null}
                    canWrite={roleFor(group.client.organization_id) !== "restricted"}
                    orgName={orgNameFor(group.client.organization_id)}
                  />
                ),
              )}

              {visibleLoose.map((secret) => (
                <LooseSecret
                  key={secret.id}
                  secret={secret}
                  isSelected={selectedSecret?.id === secret.id}
                  onClick={() => setSelectedSecret(secret)}
                  canDrag={secret.role !== "restricted"}
                  orgName={orgNameFor(secret.organization_id)}
                />
              ))}
            </div>

            {/* Drag overlay */}
            <DragOverlay>
              {activeSecret ? (
                <div className="bg-card border rounded-lg p-2 shadow-lg opacity-90 flex items-center gap-2">
                  <span className="font-medium text-sm">
                    {activeSecret.title}
                  </span>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </div>

      {/* Detail panel */}
      {selectedSecret && (
        <div className="fixed inset-0 z-40 overflow-y-auto bg-card lg:sticky lg:inset-auto lg:top-0 lg:z-auto lg:w-[400px] lg:shrink-0 lg:self-start lg:rounded-lg lg:border lg:max-h-[calc(100vh-7rem)]">
          <SecretDetailPanel
            secret={selectedSecret}
            onClose={() => setSelectedSecret(null)}
            onEdit={() => {
              setSecretToEdit(selectedSecret);
              setCreateSecretOpen(true);
            }}
            onDelete={() => setSecretToDelete(selectedSecret)}
            canWrite={selectedSecret.role !== "restricted"}
            canDelete={selectedSecret.role === "admin"}
          />
        </div>
      )}

      {/* Dialogs */}
      <CreateFolderDialog
        open={createFolderOpen}
        onOpenChange={setCreateFolderOpen}
        organizationId={organizationId}
        folderToEdit={folderToEdit}
      />

      <CreateSecretDialog
        open={createSecretOpen}
        onOpenChange={setCreateSecretOpen}
        secretToEdit={secretToEdit}
        folders={folders}
      />

      <AlertDialog
        open={!!folderToDelete}
        onOpenChange={(open) => !open && setFolderToDelete(undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer le dossier ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le dossier "{folderToDelete?.name}" sera supprimé. Les secrets
              qu'il contient ne seront plus associés à un dossier.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteFolder}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!secretToDelete}
        onOpenChange={(open) => !open && setSecretToDelete(undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer le secret ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action supprimera définitivement le secret "
              {secretToDelete?.title}".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteSecret}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
