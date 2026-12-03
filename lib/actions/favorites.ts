'use server'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireUser, getMemberships } from '@/lib/access'
import { runAction, UserError } from '@/lib/action-result'

export async function getFavorites() {
    const user = await requireUser()
    const supabase = await createClient()

    const { data: favorites, error } = await supabase
        .from('favorites')
        .select('id, resource_type, resource_id')
        .eq('user_id', user.id)

    if (error) {
        console.error('Error fetching favorites:', error)
        throw new UserError('Erreur lors de la récupération des favoris')
    }

    const orgIds = new Set((await getMemberships(user.id)).map((m) => m.organization_id))
    const adminClient = createAdminClient() as any

    const detailed = await Promise.all(
        (favorites as { id: string; resource_type: 'client' | 'project'; resource_id: string }[]).map(async (fav) => {
            // Un projet hérite de l'organisation de son client
            const { data } = fav.resource_type === 'client'
                ? await adminClient.from('clients')
                    .select('name, organization_id, deleted_at')
                    .eq('id', fav.resource_id).maybeSingle()
                : await adminClient.from('projects')
                    .select('name, deleted_at, clients(organization_id, deleted_at)')
                    .eq('id', fav.resource_id).maybeSingle()

            // Les favoris sans ressource visible sont masqués, jamais supprimés ici
            if (!data || data.deleted_at || data.clients?.deleted_at) return null
            const organizationId: string | undefined = data.organization_id ?? data.clients?.organization_id
            if (!organizationId || !orgIds.has(organizationId)) return null

            return {
                id: fav.id,
                resource_type: fav.resource_type,
                resource_id: fav.resource_id,
                resource_name: data.name as string,
                organization_id: organizationId,
            }
        })
    )

    return detailed.filter((f): f is NonNullable<typeof f> => f !== null)
}

export async function toggleFavorite(...args: Parameters<typeof toggleFavoriteImpl>) {
    return runAction(() => toggleFavoriteImpl(...args))
}

async function toggleFavoriteImpl(
    resourceType: 'client' | 'project',
    resourceId: string
) {
    const user = await requireUser()
    const supabase = await createClient() as any

    const { data: existing } = await supabase
        .from('favorites')
        .select('id')
        .eq('user_id', user.id)
        .eq('resource_type', resourceType)
        .eq('resource_id', resourceId)
        .maybeSingle()

    if (existing) {
        const { error } = await supabase.from('favorites').delete().eq('id', existing.id)

        if (error) {
            console.error('Error removing favorite:', error)
            throw new UserError('Erreur lors de la suppression du favori')
        }

        return { action: 'removed' as const, id: existing.id as string }
    }

    const { data: newFavorite, error } = await supabase
        .from('favorites')
        .insert({ user_id: user.id, resource_type: resourceType, resource_id: resourceId })
        .select()
        .single()

    if (error) {
        console.error('Error adding favorite:', error)
        throw new UserError('Erreur lors de l\'ajout du favori')
    }

    return { action: 'added' as const, id: newFavorite.id as string }
}
