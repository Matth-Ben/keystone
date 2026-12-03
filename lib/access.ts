// Contrôles d'accès partagés par les Server Actions.
// Pas de 'use server' : ces fonctions ne doivent pas être appelables par le navigateur.
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOrgRole, type OrgRole } from '@/lib/rbac'
import { UserError } from '@/lib/action-result'

export async function requireUser() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new UserError('Non authentifié')
    return user
}

export async function getMemberships(userId: string): Promise<{ organization_id: string; role: OrgRole }[]> {
    const adminClient = createAdminClient() as any
    const { data, error } = await adminClient
        .from('organization_members')
        .select('organization_id, role')
        .eq('user_id', userId)

    if (error) throw new UserError('Erreur lors de la vérification des accès')
    return data
}

/** Vérifie qu'un secret actif est accessible à l'utilisateur connecté. */
export async function requireSecretAccess(secretId: string) {
    const user = await requireUser()
    const adminClient = createAdminClient() as any
    const { data: secret, error } = await adminClient
        .from('secrets')
        .select('organization_id, client_id, folder_id, created_by')
        .eq('id', secretId)
        .is('deleted_at', null)
        .single()

    if (error || !secret) throw new UserError('Secret introuvable')

    // null = secret personnel, réservé à son créateur
    let role: OrgRole | null = null
    if (secret.organization_id) {
        role = (await requireOrgRole(secret.organization_id)).role
    } else if (secret.created_by !== user.id) {
        throw new UserError('Accès non autorisé')
    }

    return {
        user,
        role,
        secret: secret as {
            organization_id: string | null
            client_id: string | null
            folder_id: string | null
            created_by: string
        },
    }
}

/**
 * Vérifie que le client et le dossier visés appartiennent au même espace que le
 * secret. Sans cela, on pourrait injecter un secret chez une autre organisation.
 */
export async function assertSecretLinks(links: {
    organizationId: string | null
    userId: string
    clientId?: string | null
    folderId?: string | null
}) {
    const { organizationId, userId, clientId, folderId } = links
    const adminClient = createAdminClient() as any

    if (clientId) {
        if (!organizationId) throw new UserError('Un secret personnel ne peut pas être lié à un client')

        const { data: client } = await adminClient
            .from('clients')
            .select('organization_id')
            .eq('id', clientId)
            .is('deleted_at', null)
            .single()

        if (!client || client.organization_id !== organizationId) {
            throw new UserError('Ce client n\'appartient pas à cette organisation')
        }
    }

    if (folderId) {
        const { data: folder } = await adminClient
            .from('secret_folders')
            .select('organization_id, created_by')
            .eq('id', folderId)
            .single()

        const compatible = folder && (organizationId
            ? folder.organization_id === organizationId
            : folder.organization_id === null && folder.created_by === userId)

        if (!compatible) throw new UserError('Ce dossier n\'est pas accessible')
    }
}
