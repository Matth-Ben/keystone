'use client'

import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { Wand2, Eye, EyeOff, Loader2, Plus, Check, ChevronsUpDown } from 'lucide-react'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/ui/form'
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
    CommandSeparator,
} from '@/components/ui/command'
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { createSecret, updateSecret, Secret, SecretType } from '@/lib/actions/secrets'
import { unwrap } from '@/lib/action-result'
import type { SecretFolder } from '@/lib/actions/folders'
import { getClients, Client } from '@/lib/actions/clients'
import { getUserOrganizations } from '@/lib/actions/organizations'
import { useAppStore } from '@/lib/store/app-store'

interface UserOrganization {
    id: string
    name: string
    slug: string
    logo_url?: string | null
    role: string
}
import { CreateClientDialog } from '@/components/clients/create-client-dialog'
import { cn } from '@/lib/utils'
import { generatePassword } from '@/lib/utils/password'
import { compareNames } from '@/lib/secret-tree'

const formSchema = z.object({
    organization_id: z.string().optional(),
    client_id: z.string().optional(),
    type: z.enum(['ssh', 'ftp', 'db', 'cms', 'api', 'other'] as [string, ...string[]]),
    title: z.string().min(1, 'Le titre est requis'),
    password: z.string().optional(),
    username: z.string().optional(),
    host: z.string().optional(),
    port: z.string().optional(),
    url: z.string().optional(),
    db_name: z.string().optional(),
    notes: z.string().optional(),
    folder_id: z.string().optional(),
    tags: z.string().optional(),
})

const parseTags = (value?: string) =>
    [...new Set((value || '').split(',').map((t) => t.trim()).filter(Boolean))]

interface CreateSecretDialogProps {
    folders?: SecretFolder[]
    clientOrganizationId?: string
    open: boolean
    onOpenChange: (open: boolean) => void
    clientId?: string
    secretToEdit?: Secret
}

export function CreateSecretDialog({
    open,
    onOpenChange,
    clientId,
    secretToEdit,
    folders,
    clientOrganizationId
}: CreateSecretDialogProps) {
    const isEdit = !!secretToEdit
    const { currentOrganization, personalView } = useAppStore()

    const [showPassword, setShowPassword] = useState(false)
    const [organizations, setOrganizations] = useState<UserOrganization[]>([])
    const [loadingOrganizations, setLoadingOrganizations] = useState(false)
    const [clients, setClients] = useState<Client[]>([])
    const [loadingClients, setLoadingClients] = useState(false)
    const [createClientOpen, setCreateClientOpen] = useState(false)
    const [orgPopoverOpen, setOrgPopoverOpen] = useState(false)
    const [popoverOpen, setPopoverOpen] = useState(false)

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            organization_id: '',
            client_id: clientId || '',
            type: 'other',
            title: '',
            password: '',
            username: '',
            host: '',
            port: undefined,
            url: '',
            db_name: '',
            notes: '',
            folder_id: '',
            tags: '',
        },
    })

    // Watch organization_id pour charger les clients dynamiquement
    const selectedOrgId = form.watch('organization_id')

    const type = form.watch('type') as SecretType

    const handleClientCreated = (newClient: Client) => {
        if (newClient) {
            // Optimistic update : on ajoute tout de suite à la liste pour pouvoir le sélectionner
            setClients(prev => {
                // Éviter les doublons si le re-fetch est rapide ou si déjà présent
                if (prev.find(c => c.id === newClient.id)) return prev
                return [...prev, newClient].sort((a, b) => a.name.localeCompare(b.name))
            })

            // On sélectionne le nouveau client
            form.setValue('client_id', newClient.id, {
                shouldValidate: true,
                shouldDirty: true,
                shouldTouch: true
            })
        }

        // Background refresh pour être sûr de la synchro
        const orgId = currentOrganization?.id || selectedOrgId
        if (orgId) {
            // On ne met pas loadingClients à true pour éviter le flash de chargement qui cacherait la sélection
            getClients(orgId)
                .then(setClients)
                .catch(() => toast.error("Erreur lors de la mise à jour de la liste des clients"))
        }
    }

    // Charger les organisations si on est en mode "Tous mes secrets"
    useEffect(() => {
        if (open && !currentOrganization && !personalView) {
            setLoadingOrganizations(true)
            getUserOrganizations()
                .then(setOrganizations)
                .catch(() => toast.error("Erreur lors du chargement des organisations"))
                .finally(() => setLoadingOrganizations(false))
        }
    }, [open, currentOrganization, personalView])

    // Charger les clients selon l'organisation (currentOrganization ou celle sélectionnée dans le formulaire)
    useEffect(() => {
        const orgId = currentOrganization?.id || selectedOrgId
        if (open && !clientId && orgId) {
            setLoadingClients(true)
            getClients(orgId)
                .then(setClients)
                .catch(() => toast.error("Erreur lors du chargement des clients"))
                .finally(() => setLoadingClients(false))
        } else if (!orgId) {
            setClients([])
        }
    }, [open, clientId, currentOrganization, selectedOrgId])

    // Le client et le dossier dépendent de l'organisation choisie par l'utilisateur
    const selectOrganization = (organizationId: string) => {
        if (organizationId !== form.getValues('organization_id')) {
            form.setValue('client_id', '')
            form.setValue('folder_id', '')
        }
        form.setValue('organization_id', organizationId)
        setOrgPopoverOpen(false)
    }

    // L'organisation d'un secret existant ne change pas
    // Depuis une fiche client, c'est l'organisation du client qui fait foi
    const targetOrgId = secretToEdit
        ? secretToEdit.organization_id
        : clientOrganizationId || currentOrganization?.id || selectedOrgId || null
    const availableFolders = (folders || [])
        .filter((f) => f.organization_id === targetOrgId)
        .sort((a, b) => compareNames(a.name, b.name))

    useEffect(() => {
        if (open) {
            setShowPassword(false)

            // Reset de base
            form.reset({
                organization_id: secretToEdit?.organization_id || '',
                client_id: clientId || secretToEdit?.client_id || '',
                type: secretToEdit?.type || 'other',
                title: secretToEdit?.title || '',
                password: '',
                username: secretToEdit?.username || '',
                host: secretToEdit?.host || '',
                port: secretToEdit?.port?.toString() as any || '',
                url: secretToEdit?.url || '',
                db_name: secretToEdit?.db_name || '',
                notes: secretToEdit?.notes || '',
                folder_id: secretToEdit?.folder_id || '',
                tags: secretToEdit?.tags?.join(', ') || '',
            })
        }
    }, [open, secretToEdit, form, clientId])

    async function onSubmit(values: z.infer<typeof formSchema>) {
        try {
            const finalOrgId = targetOrgId
            // Client uniquement si une organisation est sélectionnée
            const finalClientId = finalOrgId ? (clientId || values.client_id || null) : null
            // En modification, null efface le champ ; en création il reste vide

            if (!isEdit && !values.password) {
                form.setError('password', { message: 'Le mot de passe est requis' })
                return
            }

            const data = {
                organization_id: finalOrgId,
                client_id: finalClientId,
                type: values.type as SecretType,
                title: values.title,
                password: values.password || undefined,
                username: values.username || null,
                host: values.host || null,
                port: values.port ? parseInt(values.port, 10) : null,
                url: values.url || null,
                db_name: values.db_name || null,
                notes: values.notes || null,
                tags: parseTags(values.tags),
                // Dossier inchangé si le sélecteur n'est pas proposé
                folder_id: folders ? values.folder_id || null : undefined,
            }

            if (secretToEdit) {
                await updateSecret(secretToEdit.id, data).then(unwrap)
                toast.success('Secret modifié')
            } else {
                await createSecret(data).then(unwrap)
                toast.success(finalOrgId ? 'Secret créé' : 'Secret personnel créé')
            }
            onOpenChange(false)
        } catch (error: any) {
            toast.error(error.message || 'Une erreur est survenue')
        }
    }

    const handleGeneratePassword = (onChange: (value: string) => void) => {
        onChange(generatePassword())
        setShowPassword(true)
        toast.success('Mot de passe généré')
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>
                        {isEdit ? 'Modifier le secret' : 'Nouveau Secret'}
                    </DialogTitle>
                    <DialogDescription>
                        {currentOrganization
                            ? 'Ajoutez des identifiants ou clés API sécurisés.'
                            : personalView
                                ? 'Ce secret ne sera visible que par vous.'
                                : 'Choisissez une organisation ou créez un secret personnel.'}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">

                        {/* Choix de l'organisation dans « Tout » */}
                        {!currentOrganization && !personalView && !isEdit && !clientOrganizationId && (
                            <div className="space-y-2">
                                <FormField
                                    control={form.control}
                                    name="organization_id"
                                    render={({ field }) => (
                                        <FormItem className="flex flex-col">
                                            <FormLabel>Organisation <span className="text-muted-foreground font-normal">(optionnel)</span></FormLabel>
                                            <Popover open={orgPopoverOpen} onOpenChange={setOrgPopoverOpen}>
                                                <PopoverTrigger asChild>
                                                    <FormControl>
                                                        <Button
                                                            variant="outline"
                                                            role="combobox"
                                                            aria-expanded={orgPopoverOpen}
                                                            className={cn(
                                                                "w-full justify-between",
                                                                !field.value && "text-muted-foreground"
                                                            )}
                                                            disabled={loadingOrganizations}
                                                        >
                                                            {loadingOrganizations ? (
                                                                <>
                                                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                                    Chargement...
                                                                </>
                                                            ) : field.value ? (
                                                                organizations.find(org => org.id === field.value)?.name
                                                            ) : (
                                                                "Secret personnel"
                                                            )}
                                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                        </Button>
                                                    </FormControl>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-[400px] p-0" align="start">
                                                    <Command>
                                                        <CommandInput placeholder="Rechercher une organisation..." />
                                                        <CommandList>
                                                            <CommandEmpty>Aucune organisation trouvée.</CommandEmpty>
                                                            <CommandGroup>
                                                                <CommandItem
                                                                    value="personnel"
                                                                    onSelect={() => {
                                                                        selectOrganization("")
                                                                    }}
                                                                    className="cursor-pointer"
                                                                >
                                                                    <Check
                                                                        className={cn(
                                                                            "mr-2 h-4 w-4",
                                                                            !field.value ? "opacity-100" : "opacity-0"
                                                                        )}
                                                                    />
                                                                    <span className="text-muted-foreground">Secret personnel</span>
                                                                </CommandItem>
                                                                {organizations.map((org) => (
                                                                    <CommandItem
                                                                        value={org.name}
                                                                        key={org.id}
                                                                        onSelect={() => {
                                                                            selectOrganization(org.id)
                                                                        }}
                                                                        className="cursor-pointer"
                                                                    >
                                                                        <Check
                                                                            className={cn(
                                                                                "mr-2 h-4 w-4",
                                                                                org.id === field.value
                                                                                    ? "opacity-100"
                                                                                    : "opacity-0"
                                                                            )}
                                                                        />
                                                                        <div className="flex items-center gap-2">
                                                                            <div className="flex h-5 w-5 items-center justify-center rounded bg-primary/10 text-xs font-semibold overflow-hidden">
                                                                                {org.logo_url ? (
                                                                                    <img
                                                                                        src={org.logo_url}
                                                                                        alt={org.name}
                                                                                        className="h-full w-full object-cover"
                                                                                    />
                                                                                ) : (
                                                                                    org.name.charAt(0).toUpperCase()
                                                                                )}
                                                                            </div>
                                                                            <span>{org.name}</span>
                                                                        </div>
                                                                    </CommandItem>
                                                                ))}
                                                            </CommandGroup>
                                                        </CommandList>
                                                    </Command>
                                                </PopoverContent>
                                            </Popover>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                        )}

                        {/* Sélection du client si organisation sélectionnée et non fourni */}
                        {targetOrgId && !clientId && (
                            <div className="space-y-2">
                                <FormField
                                    control={form.control}
                                    name="client_id"
                                    render={({ field }) => (
                                        <FormItem className="flex flex-col">
                                            <FormLabel>Client <span className="text-muted-foreground font-normal">(optionnel)</span></FormLabel>
                                            <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                                                <PopoverTrigger asChild>
                                                    <FormControl>
                                                        <Button
                                                            variant="outline"
                                                            role="combobox"
                                                            aria-expanded={popoverOpen}
                                                            className={cn(
                                                                "w-full justify-between",
                                                                !field.value && "text-muted-foreground"
                                                            )}
                                                        >
                                                            {field.value
                                                                ? clients.find(client => client.id === field.value)?.name
                                                                : "Sélectionner un client"}
                                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                        </Button>
                                                    </FormControl>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-[400px] p-0" align="start">
                                                    <Command>
                                                        <CommandInput placeholder="Rechercher un client..." />
                                                        <CommandList>
                                                            <CommandEmpty>Aucun client trouvé.</CommandEmpty>
                                                            <CommandGroup>
                                                                {clients.map((client) => (
                                                                    <CommandItem
                                                                        value={client.name}
                                                                        key={client.id}
                                                                        onSelect={() => {
                                                                            form.setValue("client_id", client.id)
                                                                            setPopoverOpen(false)
                                                                        }}
                                                                        className="cursor-pointer"
                                                                    >
                                                                        <Check
                                                                            className={cn(
                                                                                "mr-2 h-4 w-4",
                                                                                client.id === field.value
                                                                                    ? "opacity-100"
                                                                                    : "opacity-0"
                                                                            )}
                                                                        />
                                                                        <div className="flex items-center gap-2">
                                                                            <div className="flex h-5 w-5 items-center justify-center rounded bg-primary/10 text-xs font-semibold overflow-hidden">
                                                                                {client.logo_url ? (
                                                                                    <img
                                                                                        src={client.logo_url}
                                                                                        alt={client.name}
                                                                                        className="h-full w-full object-cover"
                                                                                    />
                                                                                ) : (
                                                                                    client.name.charAt(0).toUpperCase()
                                                                                )}
                                                                            </div>
                                                                            <span>{client.name}</span>
                                                                        </div>
                                                                    </CommandItem>
                                                                ))}
                                                            </CommandGroup>
                                                            <CommandSeparator />
                                                            <CommandGroup>
                                                                <CommandItem
                                                                    onSelect={() => {
                                                                        setPopoverOpen(false)
                                                                        setCreateClientOpen(true)
                                                                    }}
                                                                    className="cursor-pointer"
                                                                >
                                                                    <Plus className="mr-2 h-4 w-4" />
                                                                    Créer un nouveau client
                                                                </CommandItem>
                                                            </CommandGroup>
                                                        </CommandList>
                                                    </Command>
                                                </PopoverContent>
                                            </Popover>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="type"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Type</FormLabel>
                                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Type de secret" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="db">Base de données</SelectItem>
                                                <SelectItem value="ssh">Serveur (SSH)</SelectItem>
                                                <SelectItem value="ftp">FTP / SFTP</SelectItem>
                                                <SelectItem value="cms">CMS / Back-office</SelectItem>
                                                <SelectItem value="api">Clé API</SelectItem>
                                                <SelectItem value="other">Autre</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Nom / Titre</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: Prod DB, Stripe Live..." {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        {/* Champs conditionnels */}
                        {(type === 'db' || type === 'ssh' || type === 'ftp') && (
                            <div className="grid grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="host"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Hôte (Host)</FormLabel>
                                            <FormControl>
                                                <Input placeholder="192.168.1.1 ou db.example.com" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="port"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Port</FormLabel>
                                            <FormControl>
                                                <Input type="number" placeholder={type === 'db' ? "5432" : type === 'ssh' ? "22" : "21"} {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-4">
                            {(type === 'db' || type === 'ssh' || type === 'ftp' || type === 'cms') && (
                                <FormField
                                    control={form.control}
                                    name="username"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Utilisateur</FormLabel>
                                            <FormControl>
                                                <Input placeholder="root, postgres..." {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            )}
                            {type === 'db' && (
                                <FormField
                                    control={form.control}
                                    name="db_name"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Nom de la BDD</FormLabel>
                                            <FormControl>
                                                <Input placeholder="my_app_db" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            )}
                        </div>

                        {(type === 'api' || type === 'cms') && (
                            <FormField
                                control={form.control}
                                name="url"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>URL</FormLabel>
                                        <FormControl>
                                            <Input placeholder="https://api.stripe.com..." {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        )}

                        <FormField
                            control={form.control}
                            name="password"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>
                                        {type === 'api' ? 'Clé API / Token' : type === 'ssh' ? 'Mot de passe / Clé privée' : 'Mot de passe'}
                                        {isEdit ? ' (laisser vide pour conserver)' : ' *'}
                                    </FormLabel>
                                    <div className="flex gap-2">
                                        <div className="relative flex-1">
                                            <FormControl>
                                                <div className="relative">
                                                    <Input
                                                        type={showPassword ? "text" : "password"}
                                                        placeholder="••••••••"
                                                        autoComplete="new-password"
                                                        {...field}
                                                        className="pr-10"
                                                    />
                                                </div>
                                            </FormControl>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                                                onClick={() => setShowPassword(!showPassword)}
                                                aria-label={showPassword ? 'Masquer' : 'Afficher'}
                                                tabIndex={-1}
                                            >
                                                {showPassword ? (
                                                    <EyeOff className="h-4 w-4 text-muted-foreground" />
                                                ) : (
                                                    <Eye className="h-4 w-4 text-muted-foreground" />
                                                )}
                                            </Button>
                                        </div>

                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => handleGeneratePassword(field.onChange)}
                                            title="Générer un mot de passe sécurisé"
                                        >
                                            <Wand2 className="mr-2 h-4 w-4" />
                                            Générer
                                        </Button>
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <div className="grid gap-4 sm:grid-cols-2">
                            {availableFolders.length > 0 && (
                                <FormField
                                    control={form.control}
                                    name="folder_id"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Dossier</FormLabel>
                                            <Select
                                                value={field.value || 'none'}
                                                onValueChange={(v) => field.onChange(v === 'none' ? '' : v)}
                                            >
                                                <FormControl>
                                                    <SelectTrigger className="w-full">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    <SelectItem value="none">Aucun</SelectItem>
                                                    {availableFolders.map((f) => (
                                                        <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </FormItem>
                                    )}
                                />
                            )}
                            <FormField
                                control={form.control}
                                name="tags"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Tags <span className="text-muted-foreground font-normal">(séparés par des virgules)</span></FormLabel>
                                        <FormControl>
                                            <Input placeholder="prod, client" {...field} />
                                        </FormControl>
                                    </FormItem>
                                )}
                            />
                        </div>

                        <FormField
                            control={form.control}
                            name="notes"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Notes</FormLabel>
                                    <FormControl>
                                        <Textarea placeholder="Informations complémentaires..." className="resize-none" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <DialogFooter>
                            <Button type="submit" disabled={form.formState.isSubmitting || (loadingClients && !clientId)}>
                                {form.formState.isSubmitting ? 'Enregistrement...' : (isEdit ? 'Mettre à jour' : 'Créer')}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>

                <CreateClientDialog
                    open={createClientOpen}
                    onOpenChange={setCreateClientOpen}
                    onClientCreated={handleClientCreated}
                    organizationId={targetOrgId || undefined}
                />
            </DialogContent>
        </Dialog>
    )
}
