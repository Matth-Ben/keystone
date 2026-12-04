// Organisation de la liste des secrets : un seul ordre alphabétique pour les
// dossiers et les clients, puis les secrets rangés nulle part.

const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true })

/** Ignore majuscules et accents, et classe « Site 2 » avant « Site 10 ». */
export const compareNames = (a: string, b: string) => collator.compare(a.trim(), b.trim())

interface TreeSecret {
    title: string
    folder_id: string | null
    client_id: string | null
}

interface Named {
    id: string
    name: string
}

export type SecretGroup<S, F, C> =
    | { kind: 'folder'; id: string; name: string; folder: F; secrets: S[] }
    | { kind: 'client'; id: string; name: string; client: C; secrets: S[] }

/**
 * Le dossier prime sur le client. Un dossier vide reste affiché, un client sans
 * secret non. Un secret dont le dossier ou le client est introuvable n'est
 * jamais masqué.
 */
export function buildSecretTree<S extends TreeSecret, F extends Named, C extends Named>(
    secrets: S[],
    folders: F[],
    clients: C[],
): { groups: SecretGroup<S, F, C>[]; loose: S[] } {
    const byFolder = new Map<string, S[]>(folders.map((f) => [f.id, []]))
    const byClient = new Map<string, S[]>(clients.map((c) => [c.id, []]))
    const loose: S[] = []

    for (const secret of [...secrets].sort((a, b) => compareNames(a.title, b.title))) {
        const bucket =
            (secret.folder_id ? byFolder.get(secret.folder_id) : undefined) ??
            (secret.client_id ? byClient.get(secret.client_id) : undefined) ??
            loose
        bucket.push(secret)
    }

    const groups: SecretGroup<S, F, C>[] = [
        ...folders.map((folder) => ({
            kind: 'folder' as const,
            id: folder.id,
            name: folder.name,
            folder,
            secrets: byFolder.get(folder.id)!,
        })),
        ...clients
            .filter((client) => byClient.get(client.id)!.length > 0)
            .map((client) => ({
                kind: 'client' as const,
                id: client.id,
                name: client.name,
                client,
                secrets: byClient.get(client.id)!,
            })),
    ].sort((a, b) => compareNames(a.name, b.name))

    return { groups, loose }
}
