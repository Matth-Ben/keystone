'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { safeRedirectPath } from '@/lib/utils/safe-redirect'

export async function signInWithGoogle(next?: string) {
    const supabase = await createClient()
    const origin = (await headers()).get('origin')

    const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
            // Conserve la destination (lien d'invitation par exemple)
            // Sans destination, l'URL reste identique à celle autorisée dans Supabase
            redirectTo: next && safeRedirectPath(next) !== '/clients'
                ? `${origin}/auth/callback?next=${encodeURIComponent(safeRedirectPath(next))}`
                : `${origin}/auth/callback`,
            queryParams: {
                access_type: 'offline',
                prompt: 'consent',
            },
        },
    })

    if (error) {
        console.error('Google Sign In Error:', error)
        throw error
    }

    if (data.url) {
        redirect(data.url)
    }
}
