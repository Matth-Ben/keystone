'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { runAction, UserError } from '@/lib/action-result'

export interface UserProfile {
    id: string
    email: string
    full_name: string | null
    avatar_url: string | null
}

/**
 * Get current user profile
 */
export async function getUserProfile(): Promise<UserProfile> {
    const supabase = await createClient()

    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
        throw new UserError('Non authentifié')
    }

    // Get profile data from profiles table
    const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('full_name, avatar_url')
        .eq('id', user.id)
        .single()

    if (profileError) {
        console.error('Error fetching profile:', profileError)
    }

    return {
        id: user.id,
        email: user.email || '',
        full_name: (profile as any)?.full_name || null,
        avatar_url: (profile as any)?.avatar_url || null
    }
}

/**
 * Update user profile (name and avatar)
 */
export async function updateUserProfile(...args: Parameters<typeof updateUserProfileImpl>) {
    return runAction(() => updateUserProfileImpl(...args))
}

async function updateUserProfileImpl(data: {
    full_name: string
    avatar_url?: string
}) {
    const supabase = await createClient() as any

    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
        throw new UserError('Non authentifié')
    }

    // Update profile in profiles table
    const { error } = await supabase
        .from('profiles')
        .update({
            full_name: data.full_name,
            avatar_url: data.avatar_url
        } as any)
        .eq('id', user.id)

    if (error) {
        console.error('Error updating profile:', error)
        throw new UserError('Erreur lors de la mise à jour du profil')
    }

    revalidatePath('/settings')
    return { success: true }
}

/**
 * Update user password
 */
export async function updateUserPassword(...args: Parameters<typeof updateUserPasswordImpl>) {
    return runAction(() => updateUserPasswordImpl(...args))
}

async function updateUserPasswordImpl(data: {
    currentPassword: string
    newPassword: string
}) {
    const supabase = await createClient()

    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
        throw new UserError('Non authentifié')
    }

    // Verify current password by attempting to sign in
    const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user.email!,
        password: data.currentPassword
    })

    if (signInError) {
        throw new UserError('Mot de passe actuel incorrect')
    }

    // Update password
    const { error: updateError } = await supabase.auth.updateUser({
        password: data.newPassword
    })

    if (updateError) {
        console.error('Error updating password:', updateError)
        throw new UserError('Erreur lors de la mise à jour du mot de passe')
    }

    return { success: true }
}
