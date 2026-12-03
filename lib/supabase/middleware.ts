import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

// Tout est protégé sauf ces routes
const PUBLIC_PREFIXES = ['/login', '/register', '/reset-password', '/auth', '/invite']
// Inutiles une fois connecté (/reset-password/confirm reste accessible)
const GUEST_ONLY = ['/login', '/register', '/reset-password']

const matches = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`)

export async function updateSession(request: NextRequest) {
    let supabaseResponse = NextResponse.next({ request })

    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll() {
                    return request.cookies.getAll()
                },
                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
                    supabaseResponse = NextResponse.next({ request })
                    cookiesToSet.forEach(({ name, value, options }) =>
                        supabaseResponse.cookies.set(name, value, options)
                    )
                },
            },
        }
    )

    // IMPORTANT : aucune logique entre createServerClient et getUser()
    const {
        data: { user },
    } = await supabase.auth.getUser()

    const path = request.nextUrl.pathname

    // Conserve les cookies de session rafraîchis lors d'une redirection
    const redirectTo = (pathname: string, next?: string) => {
        const url = request.nextUrl.clone()
        url.pathname = pathname
        url.search = next ? `?next=${encodeURIComponent(next)}` : ''
        const response = NextResponse.redirect(url)
        supabaseResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie))
        return response
    }

    if (!user && path !== '/' && !PUBLIC_PREFIXES.some((p) => matches(path, p))) {
        return redirectTo('/login', `${path}${request.nextUrl.search}`)
    }

    if (user && GUEST_ONLY.includes(path)) {
        return redirectTo('/secrets')
    }

    return supabaseResponse
}
