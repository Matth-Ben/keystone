'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

interface RecentItem {
    type: 'client' | 'project'
    id: string
    name: string
    timestamp: number
    organizationId?: string | null
}

interface ValidatedRecent extends RecentItem {
    exists: boolean
    organizationId: string | null
}

// Valide les récents et retourne ceux qui existent encore avec leur organization_id
export async function validateRecents(recents: RecentItem[]): Promise<ValidatedRecent[]> {
    if (recents.length === 0) return []

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Non authentifié')

    const adminClient = createAdminClient()

    // Seules les ressources des organisations de l'utilisateur sont renvoyées
    const { data: memberships, error: membershipsError } = await adminClient
        .from('organization_members')
        .select('organization_id')
        .eq('user_id', user.id)

    // Sans cette liste, tous les récents seraient jugés inexistants puis effacés
    if (membershipsError) throw new Error('Erreur lors de la validation des récents')

    const orgIds = new Set(
        (memberships as { organization_id: string }[]).map((m) => m.organization_id)
    )

    const validated = await Promise.all(
        recents.map(async (recent): Promise<ValidatedRecent> => {
            if (recent.type === 'client') {
                const { data: client } = await adminClient
                    .from('clients')
                    .select('id, name, organization_id, deleted_at')
                    .eq('id', recent.id)
                    .single()

                if (client && !client.deleted_at && orgIds.has(client.organization_id)) {
                    return {
                        ...recent,
                        name: client.name, // Mettre à jour le nom au cas où il a changé
                        exists: true,
                        organizationId: client.organization_id,
                    }
                }
            } else if (recent.type === 'project') {
                const { data: project } = await adminClient
                    .from('projects')
                    .select('id, name, deleted_at, clients(organization_id, deleted_at)')
                    .eq('id', recent.id)
                    .single() as any

                // Un projet hérite de l'organisation de son client
                const organizationId = project?.clients?.organization_id
                if (project && !project.deleted_at && !project.clients?.deleted_at && orgIds.has(organizationId)) {
                    return {
                        ...recent,
                        name: project.name,
                        exists: true,
                        organizationId,
                    }
                }
            }

            return {
                ...recent,
                exists: false,
                organizationId: null,
            }
        })
    )

    return validated
}
