import { toast } from 'sonner'

/** Copie un texte et informe l'utilisateur, y compris en cas d'échec. */
export async function copyToClipboard(value: string | Promise<string>, label: string) {
    try {
        if (typeof value === 'string') {
            await navigator.clipboard.writeText(value)
        } else if (typeof ClipboardItem !== 'undefined') {
            // Safari n'autorise la copie que si elle démarre pendant le clic :
            // on lui remet la promesse sans l'attendre
            const blob = value.then((text) => new Blob([text], { type: 'text/plain' }))
            await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
        } else {
            await navigator.clipboard.writeText(await value)
        }
        toast.success(`${label} copié`)
        return true
    } catch {
        toast.error(`Impossible de copier : ${label.toLowerCase()}`)
        return false
    }
}
