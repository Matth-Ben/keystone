'use client'

import { useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import { signInWithGoogle } from '@/lib/actions/auth-actions'

function RegisterForm() {
    const [fullName, setFullName] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const router = useRouter()
    const searchParams = useSearchParams()
    const next = searchParams.get('next') || ''
    const supabase = createClient()

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault()

        if (password !== confirmPassword) {
            toast.error('Erreur', { description: 'Les mots de passe ne correspondent pas' })
            return
        }

        if (password.length < 8) {
            toast.error('Erreur', { description: 'Le mot de passe doit contenir au moins 8 caractères' })
            return
        }

        setLoading(true)

        try {
            const appUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin
            const callbackUrl = next
                ? `${appUrl}/auth/callback?next=${encodeURIComponent(next)}`
                : `${appUrl}/auth/callback`

            const { error } = await supabase.auth.signUp({
                email,
                password,
                options: {
                    data: { full_name: fullName },
                    emailRedirectTo: callbackUrl,
                },
            })

            if (error) throw error

            toast.success('Compte créé !', {
                description: 'Vérifiez votre email pour confirmer votre compte.',
            })

            setTimeout(() => {
                const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : '/login'
                router.push(loginHref)
            }, 2000)
        } catch (error: any) {
            toast.error('Erreur d\'inscription', {
                description: error.message || 'Une erreur est survenue',
            })
        } finally {
            setLoading(false)
        }
    }

    const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : '/login'

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900 p-4">
            <Card className="w-full max-w-md">
                <CardHeader className="space-y-1">
                    <CardTitle className="text-2xl font-bold">Créer un compte</CardTitle>
                    <CardDescription>
                        {next.startsWith('/invite/')
                            ? 'Créez votre compte pour rejoindre l\'organisation'
                            : 'Rejoignez Keystone pour gérer vos accès en toute sécurité'}
                    </CardDescription>
                </CardHeader>
                <form onSubmit={handleRegister}>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="fullName">Nom complet</Label>
                            <Input
                                id="fullName"
                                type="text"
                                placeholder="John Doe"
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                required
                                disabled={loading}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="email">Email</Label>
                            <Input
                                id="email"
                                type="email"
                                placeholder="vous@exemple.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                disabled={loading}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="password">Mot de passe</Label>
                            <Input
                                id="password"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                disabled={loading}
                                minLength={8}
                            />
                            <p className="text-xs text-muted-foreground">Minimum 8 caractères</p>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="confirmPassword">Confirmer le mot de passe</Label>
                            <Input
                                id="confirmPassword"
                                type="password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                required
                                disabled={loading}
                            />
                        </div>
                    </CardContent>
                    <CardFooter className="flex flex-col space-y-4">
                        <Button type="submit" className="w-full" disabled={loading}>
                            {loading ? 'Création...' : 'Créer mon compte'}
                        </Button>
                        <p className="text-sm text-center text-muted-foreground">
                            Déjà un compte ?{' '}
                            <Link href={loginHref} className="text-primary hover:underline font-medium">
                                Se connecter
                            </Link>
                        </p>
                    </CardFooter>
                </form>

                <div className="relative px-6 pb-2">
                    <div className="absolute inset-0 flex items-center px-6">
                        <span className="w-full border-t" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-background px-2 text-muted-foreground">
                            Ou s'inscrire avec
                        </span>
                    </div>
                </div>

                <div className="px-6 pb-6">
                    <Button variant="outline" className="w-full" onClick={() => signInWithGoogle(next || undefined)} disabled={loading}>
                        <svg className="mr-2 h-4 w-4" aria-hidden="true" focusable="false" data-prefix="fab" data-icon="google" role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 512">
                            <path fill="currentColor" d="M488 261.8C488 403.3 391.1 504 248 504 110.8 504 0 393.2 0 256S110.8 8 248 8c66.8 0 123 24.5 166.3 64.9l-67.5 64.9C258.5 52.6 94.3 116.6 94.3 256c0 86.5 69.1 156.6 153.7 156.6 98.2 0 135-70.4 140.8-106.9H248v-85.3h236.1c2.3 12.7 3.9 24.9 3.9 41.4z"></path>
                        </svg>
                        Google
                    </Button>
                </div>
            </Card>
        </div>
    )
}

export default function RegisterPage() {
    return (
        <Suspense>
            <RegisterForm />
        </Suspense>
    )
}
