'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Sidebar } from '@/components/dashboard/sidebar'
import { Topbar } from '@/components/dashboard/topbar'
import { GlobalSearch } from '@/components/dashboard/global-search'
import { useAppStore, Favorite, Organization } from '@/lib/store/app-store'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { RemovalWatcher } from '@/components/organization/removal-watcher'
import { clearOrganizationCookie } from '@/lib/actions/organization-cookie'

interface DashboardShellProps {
    children: React.ReactNode
    favorites: Favorite[]
    organizations: Organization[]
    currentOrgId?: string
    personalView: boolean
}

export function DashboardShell({ children, favorites, organizations, currentOrgId, personalView }: DashboardShellProps) {
    const [searchOpen, setSearchOpen] = useState(false)
    const { sidebarOpen, setSidebarOpen, setCurrentOrganization, setPersonalView, setFavorites } = useAppStore()
    const pathname = usePathname()

    const currentOrg = organizations.find((o) => o.id === currentOrgId)
    // Cookie pointant vers une organisation dont on n'est plus membre
    const staleCookie = !!currentOrgId && !currentOrg

    // Le serveur (cookie) fait foi : le store du navigateur s'aligne dessus
    useEffect(() => {
        setCurrentOrganization(currentOrg ?? null)
    }, [currentOrg, setCurrentOrganization])

    useEffect(() => {
        setPersonalView(personalView)
    }, [personalView, setPersonalView])

    useEffect(() => {
        setFavorites(favorites)
    }, [favorites, setFavorites])

    // Referme le menu mobile après une navigation
    useEffect(() => {
        setSidebarOpen(false)
    }, [pathname, setSidebarOpen])

    useEffect(() => {
        if (staleCookie) {
            clearOrganizationCookie().then(() => window.location.reload())
        }
    }, [staleCookie])

    if (staleCookie) {
        return <div className="flex h-screen items-center justify-center">Redirection...</div>
    }

    return (
        <div className="flex h-dvh overflow-hidden bg-background">
            {currentOrg && (
                <RemovalWatcher organizationId={currentOrg.id} organizationName={currentOrg.name} />
            )}

            {/* Desktop Sidebar */}
            <aside className="hidden md:block">
                <Sidebar favorites={favorites} organizations={organizations} currentOrgId={currentOrgId} personalView={personalView} />
            </aside>

            {/* Mobile Sidebar */}
            <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
                <SheetContent side="left" className="w-64 p-0">
                    <SheetTitle className="sr-only">Menu de navigation</SheetTitle>
                    <Sidebar favorites={favorites} organizations={organizations} currentOrgId={currentOrgId} personalView={personalView} />
                </SheetContent>
            </Sheet>

            {/* Main content */}
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                <Topbar onOpenSearch={() => setSearchOpen(true)} />

                <main className="flex-1 overflow-y-auto p-4 md:p-6">
                    {children}
                </main>
            </div>

            {/* Global Search */}
            <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
        </div>
    )
}
